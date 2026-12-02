#!/usr/bin/env bash
# Автозапуск Cardinal Plus на Linux: после входа в систему откроется окно терминала с программой (как на Windows).
# Включить:   bash autostart.sh
# Выключить:  bash autostart.sh off

cd "$(dirname "$(readlink -f "$0")")" || exit 1
NAME="cardinal-plus"
TITLE="Cardinal Plus"
DIR="$(pwd)"
LAUNCHER="$HOME/.local/bin/$NAME-start"
DESKTOP="$HOME/.config/autostart/$NAME.desktop"

if [ "$1" = "off" ]; then
    rm -f "$DESKTOP" "$LAUNCHER"
    echo "Автозапуск $TITLE выключен."
    exit 0
fi

# маленький запускатор без пробелов в пути — так его понимают все терминалы
mkdir -p "$(dirname "$LAUNCHER")" "$(dirname "$DESKTOP")"
cat > "$LAUNCHER" <<EOF
#!/usr/bin/env bash
sleep 10   # даём системе подключиться к интернету
cd "$DIR" && exec bash start.sh
EOF
chmod +x "$LAUNCHER"

if command -v x-terminal-emulator >/dev/null 2>&1; then
    EXEC="x-terminal-emulator -T \"$TITLE\" -e $LAUNCHER"
    TERM_LINE="Terminal=false"
else
    EXEC="$LAUNCHER"
    TERM_LINE="Terminal=true"
fi
cat > "$DESKTOP" <<EOF
[Desktop Entry]
Type=Application
Name=$TITLE
Comment=Запуск $TITLE после входа в систему
Exec=$EXEC
$TERM_LINE
X-GNOME-Autostart-enabled=true
EOF
echo "✅ Автозапуск $TITLE включён: после входа в систему откроется окно с программой."
echo "   Выключить: bash autostart.sh off"
