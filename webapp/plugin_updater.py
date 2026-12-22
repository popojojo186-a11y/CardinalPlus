"""
Клиент 1-клик обновлений плагинов из Sqeye Shop для Cardinal Plus.

Безопасность (Zero-Trust):
- В Cardinal Plus нет секретов магазина.
- Для купленных плагинов отправляется уже вшитый в .py токен SQEYE_LICENSE (RSA-2048).
- Для копий разработчика (SQEYE_LICENSE == "") можно указать личный X-Dev-Key в configs/webapp.json.
"""
from __future__ import annotations

import hashlib
import logging
import re
import threading
import time
from urllib.parse import urlparse

import requests

from webapp import config as webapp_config
from webapp import plugin_installer

logger = logging.getLogger("FPC.webapp")

# Публичный адрес GitHub Gist-маяка (JSON вида {"url": "https://..."}).
# Без секретов: только указывает текущий HTTPS-адрес SqeyeShop для 1-клик обновлений плагинов.
DEFAULT_BEACON_URL = "https://gist.githubusercontent.com/popojojo186-a11y/aa8b814fea156ff73ded51a521adfe3e/raw/sqeyeshop_endpoint.json"

_LOCK = threading.RLock()
_URL_CACHE = {"url": "", "at": 0.0, "via_beacon": False}
_UPD_CACHE = {"updates": {}, "checked_at": 0.0, "shop_url": "", "error": ""}


class UpdateError(Exception):
    pass


def _valid_endpoint(url: str) -> str:
    u = str(url or "").strip().rstrip("/")
    if not u:
        return ""
    p = urlparse(u)
    if p.scheme == "https" and p.netloc:
        return u
    if p.scheme == "http" and p.hostname in ("127.0.0.1", "localhost"):
        return u
    return ""


def _mask_key(k: str) -> str:
    s = str(k or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "*" * len(s)
    return f"{s[:4]}…{s[-4:]}"


def get_settings() -> dict:
    cfg = webapp_config.load()
    dk = str(cfg.get("sqeye_dev_key") or "").strip()
    u = str(cfg.get("sqeye_update_url") or "").strip()
    b = str(cfg.get("sqeye_beacon_url") or "").strip()
    eff_b = b or DEFAULT_BEACON_URL
    return {
        "sqeye_update_url": u,
        "sqeye_beacon_url": b,
        "effective_beacon_url": eff_b,
        "configured": bool(_valid_endpoint(u) or _valid_endpoint(eff_b)),
        "dev_key_set": bool(dk),
        "dev_key_masked": _mask_key(dk),
    }


def save_settings(data: dict) -> dict:
    cfg = webapp_config.load()
    if "sqeye_update_url" in data:
        raw = str(data.get("sqeye_update_url") or "").strip().rstrip("/")
        if raw and not _valid_endpoint(raw):
            raise UpdateError("Адрес SqeyeShop должен начинаться с https:// (или http://127.0.0.1).")
        cfg["sqeye_update_url"] = raw
    if "sqeye_beacon_url" in data:
        raw = str(data.get("sqeye_beacon_url") or "").strip()
        if raw and not _valid_endpoint(raw):
            raise UpdateError("Адрес маяка должен начинаться с https:// (или http://127.0.0.1).")
        cfg["sqeye_beacon_url"] = raw
    if data.get("clear_dev_key"):
        cfg["sqeye_dev_key"] = ""
    elif str(data.get("sqeye_dev_key") or "").strip():
        cfg["sqeye_dev_key"] = str(data.get("sqeye_dev_key")).strip()
    webapp_config.save(cfg)
    with _LOCK:
        _URL_CACHE.update(url="", at=0.0, via_beacon=False)
        _UPD_CACHE.update(checked_at=0.0, error="")
    return get_settings()


def resolve_shop_url(force: bool = False) -> tuple[str, bool]:
    """Возвращает (base_url, via_beacon)."""
    cfg = webapp_config.load()
    direct = _valid_endpoint(cfg.get("sqeye_update_url") or "")
    if direct:
        return direct, False
    beacon = _valid_endpoint(cfg.get("sqeye_beacon_url") or DEFAULT_BEACON_URL)
    if not beacon:
        raise UpdateError("Не задан адрес SqeyeShop или ссылка на маяк обновлений. Нажмите ⚙ на вкладке «Плагины».")
    now = time.time()
    with _LOCK:
        if not force and _URL_CACHE["url"] and _URL_CACHE["via_beacon"] and (now - _URL_CACHE["at"] < 300):
            return _URL_CACHE["url"], True
    try:
        r = requests.get(beacon, timeout=10, headers={"Cache-Control": "no-cache", "User-Agent": "CardinalPlus-Updater/1.0"})
        if r.status_code != 200:
            raise UpdateError(f"Маяк обновлений недоступен (HTTP {r.status_code}).")
        j = r.json()
        resolved = _valid_endpoint((j or {}).get("url") or "")
        if not resolved:
            raise UpdateError("В маяке обновлений указан некорректный адрес магазина.")
    except UpdateError:
        raise
    except Exception as e:
        raise UpdateError(f"Не удалось прочитать маяк обновлений: {str(e)[:120]}")
    with _LOCK:
        _URL_CACHE.update(url=resolved, at=now, via_beacon=True)
    return resolved, True


def _collect_sqeye_plugins(cardinal) -> list[dict]:
    out = []
    for uuid, p in (getattr(cardinal, "plugins", None) or {}).items():
        mod = getattr(p, "plugin", None)
        if mod is None:
            continue
        if not callable(getattr(mod, "sqeye_license", None)) and not hasattr(mod, "SQEYE_LICENSE"):
            continue
        out.append({
            "uuid": str(uuid),
            "version": str(getattr(p, "version", "") or ""),
            "license": str(getattr(mod, "SQEYE_LICENSE", "") or ""),
        })
    return out


def _headers() -> dict:
    h = {"Content-Type": "application/json", "User-Agent": "CardinalPlus-Updater/1.0"}
    dk = str(webapp_config.load().get("sqeye_dev_key") or "").strip()
    if dk:
        h["X-Dev-Key"] = dk
    return h


def _post_with_beacon_retry(path: str, payload: dict, timeout: int = 18) -> tuple[dict, str]:
    base_url, via_beacon = resolve_shop_url(force=False)
    for attempt in range(2):
        try:
            r = requests.post(base_url + path, json=payload, headers=_headers(), timeout=timeout)
            try:
                data = r.json()
            except ValueError:
                raise UpdateError(f"Сервер SqeyeShop вернул некорректный ответ (HTTP {r.status_code}).")
            if r.status_code != 200 or not (isinstance(data, dict) and data.get("ok")):
                err = (data or {}).get("error") if isinstance(data, dict) else f"HTTP {r.status_code}"
                raise UpdateError(str(err or f"Ошибка SqeyeShop (HTTP {r.status_code})"))
            return data.get("result") or {}, base_url
        except UpdateError:
            raise
        except Exception as e:
            if attempt == 0 and via_beacon:
                base_url, _ = resolve_shop_url(force=True)
                continue
            raise UpdateError(f"Нет связи с SqeyeShop ({base_url}): {str(e)[:120]}")
    raise UpdateError("Нет связи с SqeyeShop.")


def cached_updates() -> dict:
    with _LOCK:
        return {
            "updates": dict(_UPD_CACHE["updates"]),
            "checked_at": int(_UPD_CACHE["checked_at"]),
            "shop_url": _UPD_CACHE["shop_url"],
            "error": _UPD_CACHE["error"],
            "settings": get_settings(),
        }


def check_updates(cardinal, force: bool = False) -> dict:
    now = time.time()
    with _LOCK:
        if not force and _UPD_CACHE["checked_at"] and (now - _UPD_CACHE["checked_at"] < 600):
            return cached_updates()
    plugins = _collect_sqeye_plugins(cardinal)
    if not plugins:
        with _LOCK:
            _UPD_CACHE.update(updates={}, checked_at=now, shop_url="", error="")
        return cached_updates()
    try:
        res, used_url = _post_with_beacon_retry("/api/updates/check", {"plugins": plugins}, timeout=15)
        raw_upd = res.get("updates") if isinstance(res, dict) else {}
        if not isinstance(raw_upd, dict):
            raw_upd = {}
        with _LOCK:
            _UPD_CACHE.update(updates=raw_upd, checked_at=time.time(), shop_url=str(res.get("shop_url") or used_url), error="")
        return cached_updates()
    except UpdateError as e:
        with _LOCK:
            _UPD_CACHE["error"] = str(e)
        raise


def apply_update(cardinal, uuid: str) -> dict:
    uid = str(uuid or "").strip()
    p = (getattr(cardinal, "plugins", None) or {}).get(uid)
    if p is None:
        raise UpdateError("Плагин не найден.")
    mod = getattr(p, "plugin", None)
    tok = str(getattr(mod, "SQEYE_LICENSE", "") or "")
    res, _ = _post_with_beacon_retry("/api/updates/download", {"uuid": uid, "license": tok}, timeout=45)
    source = res.get("source")
    fname = str(res.get("filename") or f"{uid}.py")
    want_sha = str(res.get("sha256") or "").strip().lower()
    if not isinstance(source, str) or not source:
        raise UpdateError("SqeyeShop вернул пустой файл плагина.")
    got_sha = hashlib.sha256(source.encode("utf-8")).hexdigest().lower()
    if want_sha and got_sha != want_sha:
        raise UpdateError("Контрольная сумма SHA-256 не совпала — обновление отменено.")
    try:
        inst = plugin_installer.install(cardinal, fname, source, expect_uuid=uid)
    except plugin_installer.InstallError as e:
        raise UpdateError(str(e))
    with _LOCK:
        cur_u = _UPD_CACHE["updates"].get(uid)
        if isinstance(cur_u, dict):
            _UPD_CACHE["updates"][uid] = {**cur_u, "available": False, "current": str(res.get("version") or cur_u.get("version") or "")}
    return inst


def apply_all(cardinal, uuids: list[str] | None = None) -> dict:
    with _LOCK:
        avail = [u for u, info in _UPD_CACHE["updates"].items() if isinstance(info, dict) and info.get("available")]
    targets = [u for u in (uuids or avail) if u in avail or uuids]
    if not targets:
        return {"updated": [], "failed": []}
    updated, failed = [], []
    for uid in targets:
        try:
            r = apply_update(cardinal, uid)
            updated.append({"uuid": uid, "name": r.get("name"), "version": r.get("version"), "restart": bool(r.get("restart"))})
        except Exception as e:
            failed.append({"uuid": uid, "error": str(e)})
    return {"updated": updated, "failed": failed}
