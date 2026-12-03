"""
Автоматический HTTPS-туннель через Cloudflare (quick tunnel, без аккаунта и домена).

Cardinal сам открывает исходящее соединение к Cloudflare, а тот выдаёт публичную ссылку
https://<слова>.trycloudflare.com, которая ведёт на локальный веб-сервер Mini App.
Ссылка меняется при каждом перезапуске — поэтому при её получении вызывается on_url,
и Cardinal обновляет кнопку приложения в боте.
"""
from __future__ import annotations

import atexit
import logging
import os
import platform
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import threading
import time
from typing import Callable
from urllib.parse import urlparse

import requests

from webapp import procguard

logger = logging.getLogger("FPC.webapp")

BIN_DIR = os.path.join("storage", "bin")
RELEASE_URL = "https://github.com/cloudflare/cloudflared/releases/latest/download/"
URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
# Cloudflare ограничил выдачу бесплатных туннелей этому IP (слишком много запусков подряд): ответ 429
RATE_LIMIT_RE = re.compile(r"\b429\b|Too Many Requests|Tunnelstore request failed|error code: 1015|"
                           r"invalid UUID length: 0|failed to unmarshal quick Tunnel", re.I)
RATE_LIMIT_WAITS = (15 * 60, 30 * 60)   # первая пауза 15 минут, следующие — 30
# Проверка, что адрес туннеля ещё жив. После долгого обрыва интернета Cloudflare удаляет адрес trycloudflare,
# а cloudflared об этом не узнаёт и продолжает работать с мёртвым адресом — тогда берём новый.
HEALTH_EVERY = 60          # секунд между проверками
HEALTH_GRACE = 90          # новый адрес первые полторы минуты не проверяем — он ещё расходится по DNS
HEALTH_STRIKES = 3         # столько неудачных проверок подряд — и туннель пересоздаётся
DOH_SERVERS = ("https://cloudflare-dns.com/dns-query", "https://dns.google/resolve")


def url_alive(url: str) -> bool | None:
    """
    True — адрес работает; False — Cloudflare его уже не знает (домена нет или «туннель не найден», ошибка 530);
    None — проверить не получилось (нет интернета), тогда ничего не делаем.
    """
    host = urlparse(url).hostname
    known = None
    for server in DOH_SERVERS:
        try:
            r = requests.get(server, params={"name": host, "type": "A"}, headers={"accept": "application/dns-json"},
                             timeout=10)
            data = r.json()
        except (requests.RequestException, ValueError):
            continue
        if data.get("Status") == 0 and any(a.get("type") == 1 for a in data.get("Answer") or []):
            known = True
            break
        if data.get("Status") in (0, 3):    # ответ «такого домена нет»
            return False
    if known is None:
        return None
    try:
        r = requests.head(url + "/", timeout=15, allow_redirects=False)
    except requests.RequestException:
        return None
    return r.status_code != 530             # 530 — Cloudflare: туннель с таким адресом не подключён


def _asset_name() -> tuple[str, str]:
    """Имя файла в релизах cloudflared и имя локального бинарника."""
    system = platform.system().lower()
    machine = platform.machine().lower()
    if machine in ("x86_64", "amd64"):
        arch = "amd64"
    elif machine in ("aarch64", "arm64"):
        arch = "arm64"
    elif machine.startswith("arm"):
        arch = "arm"
    elif machine in ("i386", "i686", "x86"):
        arch = "386"
    else:
        arch = "amd64"

    if system == "windows":
        return f"cloudflared-windows-{'386' if arch == '386' else 'amd64'}.exe", "cloudflared.exe"
    if system == "darwin":
        return f"cloudflared-darwin-{'arm64' if arch == 'arm64' else 'amd64'}.tgz", "cloudflared"
    return f"cloudflared-linux-{arch}", "cloudflared"


def find_or_download() -> str:
    """Возвращает путь к cloudflared: системный, ранее скачанный или скачивает с GitHub Cloudflare."""
    system_bin = shutil.which("cloudflared")
    if system_bin:
        return system_bin

    asset, local_name = _asset_name()
    local_path = os.path.join(BIN_DIR, local_name)
    if os.path.exists(local_path):
        return local_path

    os.makedirs(BIN_DIR, exist_ok=True)
    url = RELEASE_URL + asset
    logger.info(f"Mini App: скачиваю cloudflared для туннеля ({asset}), это нужно один раз...")
    tmp_path = os.path.join(BIN_DIR, asset + ".part")
    with requests.get(url, stream=True, timeout=60) as r:
        r.raise_for_status()
        with open(tmp_path, "wb") as f:
            for chunk in r.iter_content(chunk_size=1024 * 256):
                f.write(chunk)

    if asset.endswith(".tgz"):
        with tarfile.open(tmp_path, "r:gz") as tar:
            member = next(m for m in tar.getmembers() if os.path.basename(m.name) == "cloudflared")
            with tar.extractfile(member) as src, open(local_path, "wb") as dst:
                shutil.copyfileobj(src, dst)
        os.remove(tmp_path)
    else:
        os.replace(tmp_path, local_path)

    if os.name != "nt":
        os.chmod(local_path, os.stat(local_path).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    logger.info("Mini App: cloudflared скачан.")
    return local_path


class CloudflareTunnel:
    def __init__(self, local_port: int, on_url: Callable[[str], None]):
        self.local_port = local_port
        self.on_url = on_url
        self.url: str | None = None
        self.process: subprocess.Popen | None = None
        self._stopped = False
        self._limited = False   # cloudflared сообщил, что Cloudflare ограничил выдачу туннелей
        self._url_since = 0.0   # когда получен текущий адрес
        atexit.register(self.stop)

    def start(self):
        threading.Thread(target=self._supervise, daemon=True, name="webapp-tunnel").start()
        threading.Thread(target=self._watch_url, daemon=True, name="webapp-tunnel-health").start()

    def _watch_url(self):
        """Раз в минуту проверяем адрес; если Cloudflare его удалил — перезапускаем cloudflared ради нового адреса."""
        strikes, checked = 0, None
        while not self._stopped:
            self._sleep(HEALTH_EVERY)
            url, proc = self.url, self.process
            if self._stopped or not url or proc is None or proc.poll() is not None                     or time.time() - self._url_since < HEALTH_GRACE:
                strikes = 0
                continue
            if url != checked:
                strikes, checked = 0, url
            try:
                alive = url_alive(url)
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                alive = None
            if alive is False:
                strikes += 1
                logger.debug(f"Mini App: адрес {url} не отвечает ({strikes}/{HEALTH_STRIKES}).")
            elif alive:
                strikes = 0
            if strikes >= HEALTH_STRIKES and url == self.url and proc is self.process:
                strikes = 0
                logger.warning("Mini App: Cloudflare удалил адрес приложения (так бывает после долгого обрыва интернета). "
                               "Получаю новый адрес — кнопка в боте обновится сама.")
                try:
                    proc.terminate()
                except OSError:
                    pass

    def stop(self):
        self._stopped = True
        if self.process and self.process.poll() is None:
            try:
                self.process.terminate()
            except OSError:
                pass

    def _sleep(self, seconds: float) -> None:
        """Пауза, которую прерывает остановка туннеля."""
        end = time.time() + seconds
        while not self._stopped and time.time() < end:
            time.sleep(min(1.0, end - time.time()))

    def _supervise(self):
        procguard.kill_orphans(f"http://127.0.0.1:{self.local_port}")  # туннели, брошенные прошлыми запусками
        delay = 5
        limits = 0
        while not self._stopped:
            try:
                binary = find_or_download()
            except Exception:
                logger.error("Mini App: не удалось скачать cloudflared. Повторю через минуту.")
                logger.debug("TRACEBACK", exc_info=True)
                time.sleep(60)
                continue

            started = time.time()
            try:
                self._run_once(binary)
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
            if self._stopped:
                return
            if self._limited:
                # Частые повторы только продлевают ограничение — ждём, пока Cloudflare его снимет.
                wait = RATE_LIMIT_WAITS[min(limits, len(RATE_LIMIT_WAITS) - 1)]
                limits += 1
                delay = 5
                logger.warning("Mini App: Cloudflare временно не выдаёт туннели вашему интернет-адресу — слишком много "
                               "запусков подряд (ответ 429). Это не ошибка Cardinal Plus и не вашего компьютера: "
                               f"ограничение снимется само. Повторю через {wait // 60} мин. "
                               "Не перезапускайте Cardinal и магазин часто: каждый запуск просит новый туннель.")
                self._sleep(wait)
                continue
            limits = 0
            # Если туннель проработал долго — перезапускаем быстро, иначе увеличиваем паузу.
            delay = 5 if time.time() - started > 300 else min(delay * 2, 300)
            logger.warning(f"Mini App: туннель остановился, перезапуск через {delay} сек.")
            self._sleep(delay)

    def _run_once(self, binary: str):
        cmd = [binary, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{self.local_port}"]
        kwargs = procguard.popen_kwargs()
        if os.name == "nt":
            kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        self.process = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                                        stdin=subprocess.DEVNULL, text=True, encoding="utf-8",
                                        errors="replace", bufsize=1, **kwargs)
        procguard.bind_to_parent(self.process)  # закроется вместе с Cardinal, даже если окно закрыли крестиком
        logger.info("Mini App: запускаю туннель Cloudflare...")
        pending_url = None
        self._limited = False
        for line in self.process.stderr:
            logger.debug(f"cloudflared: {line.rstrip()}")
            if RATE_LIMIT_RE.search(line):
                self._limited = True
            m = URL_RE.search(line)
            if m:
                pending_url = m.group(0)
            # Адрес отдаём дальше только когда туннель реально подключился к Cloudflare.
            if pending_url and pending_url != self.url and "Registered tunnel connection" in line:
                self.url = pending_url
                self._url_since = time.time()
                logger.info(f"Mini App: туннель подключён, адрес {self.url}")
                try:
                    self.on_url(self.url)
                except Exception:
                    logger.error("Mini App: не удалось применить новый адрес.")
                    logger.debug("TRACEBACK", exc_info=True)
        self.process.wait()
        self.url = None
