#!/usr/bin/env bash
# Cardinal Plus — запуск на Linux (вместо Setup.bat и Start.bat).
# Запуск: откройте терминал в этой папке и выполните:  bash start.sh
# В первый раз скрипт сам подготовит отдельный Python (папка .venv) и поставит библиотеки — нужен интернет.
# Автозапуск после входа в систему: bash autostart.sh

cd "$(dirname "$(readlink -f "$0")")" || exit 1
APP_NAME="Cardinal Plus"
MAIN="main.py"
VENV=".venv"
PY="$VENV/bin/python"

pause() { if [ -t 0 ]; then echo; read -n 1 -s -r -p "Нажмите любую клавишу, чтобы закрыть окно…"; echo; fi; }
fail() { echo; echo "❌ $1"; pause; exit 1; }

command -v python3 >/dev/null 2>&1 || fail "Не найден python3. Установите его: sudo apt install python3"

# 1. Отдельный Python для программы (системный Linux не даёт ставить библиотеки «в себя»)
if [ ! -x "$PY" ] || ! "$PY" -m pip --version >/dev/null 2>&1; then
    echo "Первый запуск: готовлю Python для $APP_NAME (папка $VENV)…"
    rm -rf "$VENV"
    if ! python3 -m venv "$VENV" >/dev/null 2>&1; then
        # нет пакета python3-venv — обходимся без него: окружение без pip, pip — с официального сайта
        rm -rf "$VENV"
        python3 -m venv --without-pip "$VENV" || fail "Не получилось создать окружение Python. Выполните: sudo apt install python3-venv — и запустите снова."
        echo "Скачиваю pip с bootstrap.pypa.io…"
        if command -v curl >/dev/null 2>&1; then
            curl -fsSL https://bootstrap.pypa.io/get-pip.py -o "$VENV/get-pip.py"
        else
            wget -q https://bootstrap.pypa.io/get-pip.py -O "$VENV/get-pip.py"
        fi
        [ -s "$VENV/get-pip.py" ] || fail "Не удалось скачать pip — проверьте интернет."
        "$PY" "$VENV/get-pip.py" -q || fail "Не получилось поставить pip."
        rm -f "$VENV/get-pip.py"
    fi
fi

# 2. Библиотеки — ставим, если их ещё нет или requirements.txt изменился (например, после обновления)
STAMP="$VENV/.requirements"
if [ "$(cat "$STAMP" 2>/dev/null)" != "$(sha256sum requirements.txt | cut -d' ' -f1)" ]; then
    echo "Ставлю библиотеки…"
    "$PY" -m pip install -q --disable-pip-version-check -r requirements.txt || fail "Не получилось поставить библиотеки — проверьте интернет и запустите ещё раз."
    sha256sum requirements.txt | cut -d' ' -f1 > "$STAMP"
fi

# 3. Запуск
echo "Запускаю $APP_NAME…"
"$PY" "$MAIN"
echo
echo "$APP_NAME остановлен."
pause
