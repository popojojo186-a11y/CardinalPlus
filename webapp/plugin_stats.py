"""
Сброс статистики и истории для выбранных плагинов в Cardinal Plus.

Безопасность:
- Удаляются только завершённые записи истории/статистики (JOBS, RENTALS, LOGS, _HISTORY deque, EVENTS_PATH)
  либо вызывается пользовательский хук WEBAPP["reset_stats"].
- Настройки (CONFIG), правила, аккаунты, ключи, владельцы и активные заказы/аренды НЕ затрагиваются.
"""
from __future__ import annotations

import json
import logging
import os
from collections import deque
from contextlib import nullcontext
from typing import Any

from webapp import plugin_api

logger = logging.getLogger("FPC.webapp")


def _lock_ctx(mod):
    lock = getattr(mod, "_lock", None)
    return lock if (lock is not None and hasattr(lock, "__enter__") and hasattr(lock, "__exit__")) else nullcontext()


def _write_json_atomic(path: str, data: Any) -> None:
    d = os.path.dirname(path)
    if d:
        os.makedirs(d, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def _count_file_lines(path: str) -> int:
    if not path or not os.path.exists(path):
        return 0
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            return sum(1 for ln in f if ln.strip())
    except OSError:
        return 0


def _inspect_plugin(uuid: str, p) -> dict:
    mod = getattr(p, "plugin", None)
    spec = (plugin_api.get_webapp_spec(mod) if mod is not None else None) or {}
    icon = spec.get("icon") or "🧩"
    base = {
        "uuid": uuid,
        "name": getattr(p, "name", uuid),
        "version": getattr(p, "version", ""),
        "icon": icon,
        "enabled": bool(getattr(p, "enabled", True)),
        "supported": False,
        "removable": 0,
        "active_kept": 0,
        "summary": "нет поддерживаемой статистики",
    }
    if mod is None:
        return base

    # 1. Пользовательский хук плагина
    if callable(spec.get("reset_stats")):
        base["supported"] = True
        sum_fn = spec.get("stats_summary")
        if callable(sum_fn):
            try:
                info = sum_fn(None) or {}
                if isinstance(info, dict):
                    base["removable"] = max(0, int(info.get("removable") or 0))
                    base["active_kept"] = max(0, int(info.get("active_kept") or 0))
                    base["summary"] = str(info.get("summary") or ("статистика пуста" if not base["removable"] else f"записей: {base['removable']}"))
                else:
                    base["summary"] = str(info)
            except Exception:
                base["summary"] = "доступна очистка"
        else:
            base["summary"] = "доступна очистка"
        return base

    parts: list[str] = []
    removable = 0
    active_kept = 0
    supported = False

    # 2. JOBS dict (sqeye_autosmm, sqeye_stars, sqeye_gifts, sqeye_premium)
    jobs = getattr(mod, "JOBS", None)
    if isinstance(jobs, dict):
        supported = True
        active_states = set(getattr(mod, "ACTIVE", ()) or ())
        with _lock_ctx(mod):
            rem = sum(1 for j in jobs.values() if not isinstance(j, dict) or j.get("state") not in active_states)
            act = len(jobs) - rem
        removable += rem
        active_kept += act
        if rem:
            parts.append(f"завершённых заказов: {rem}")

    # 3. RENTALS dict (sqeye_rent)
    rentals = getattr(mod, "RENTALS", None)
    if isinstance(rentals, dict):
        supported = True
        live_states = set(getattr(mod, "LIVE", None) or getattr(mod, "ACTIVE", ()) or ())
        with _lock_ctx(mod):
            rem = sum(1 for r in rentals.values() if not isinstance(r, dict) or r.get("state") not in live_states)
            act = len(rentals) - rem
        removable += rem
        active_kept += act
        if rem:
            parts.append(f"аренд в истории: {rem}")

    # 4. LOGS list (sqeye_ai_support)
    logs = getattr(mod, "LOGS", None)
    if isinstance(logs, list):
        supported = True
        with _lock_ctx(mod):
            rem = len(logs)
        st = getattr(mod, "_STATE", None)
        dcalls = int(st.get("daily_calls") or 0) if isinstance(st, dict) else 0
        removable += rem
        if rem:
            parts.append(f"записей лога: {rem}")
        if dcalls > 0:
            parts.append(f"запросов за день: {dcalls}")

    # 5. _HISTORY deque + EVENTS_PATH (steam_guard_sender; НЕ трогаем dict _HISTORY в ai_support!)
    hist = getattr(mod, "_HISTORY", None)
    has_code_hist = isinstance(hist, deque) or (hasattr(mod, "HISTORY_PATH") and callable(getattr(mod, "save_history", None)))
    if has_code_hist and isinstance(hist, (deque, list)):
        supported = True
        rem = len(hist)
        removable += rem
        if rem:
            parts.append(f"выдач: {rem}")

    ev_path = getattr(mod, "EVENTS_PATH", None)
    if isinstance(ev_path, str) and ev_path:
        supported = True
        ev_cnt = _count_file_lines(ev_path)
        removable += ev_cnt
        if ev_cnt:
            parts.append(f"событий: {ev_cnt}")

    base["supported"] = supported
    base["removable"] = removable
    base["active_kept"] = active_kept
    if not supported:
        base["summary"] = "нет поддерживаемой статистики"
    elif parts:
        txt = " · ".join(parts)
        if active_kept > 0:
            txt += f" (активных сохранится: {active_kept})"
        base["summary"] = txt
    else:
        base["summary"] = f"статистика пуста (активных: {active_kept})" if active_kept > 0 else "статистика пуста"
    return base


def _reset_one(uuid: str, p, cardinal) -> dict:
    mod = getattr(p, "plugin", None)
    if mod is None:
        return {"uuid": uuid, "name": getattr(p, "name", uuid), "ok": False, "removed": 0, "active_kept": 0, "error": "Модуль плагина не загружен"}
    spec = plugin_api.get_webapp_spec(mod) or {}

    if callable(spec.get("reset_stats")):
        res = spec["reset_stats"](cardinal)
        removed = int(res.get("removed") or 0) if isinstance(res, dict) else 0
        kept = int(res.get("active_kept") or 0) if isinstance(res, dict) else 0
        return {"uuid": uuid, "name": getattr(p, "name", uuid), "ok": True, "removed": removed, "active_kept": kept}

    removed = 0
    active_kept = 0
    supported = False

    # JOBS
    jobs = getattr(mod, "JOBS", None)
    if isinstance(jobs, dict):
        supported = True
        active_states = set(getattr(mod, "ACTIVE", ()) or ())
        with _lock_ctx(mod):
            drop_keys = [k for k, j in list(jobs.items()) if not isinstance(j, dict) or j.get("state") not in active_states]
            for k in drop_keys:
                jobs.pop(k, None)
            removed += len(drop_keys)
            active_kept += len(jobs)
            save_fn = getattr(mod, "save_jobs", None)
            if callable(save_fn):
                save_fn()
            elif isinstance(getattr(mod, "JOBS_PATH", None), str):
                _write_json_atomic(mod.JOBS_PATH, jobs)

    # RENTALS
    rentals = getattr(mod, "RENTALS", None)
    if isinstance(rentals, dict):
        supported = True
        live_states = set(getattr(mod, "LIVE", None) or getattr(mod, "ACTIVE", ()) or ())
        with _lock_ctx(mod):
            drop_keys = [k for k, r in list(rentals.items()) if not isinstance(r, dict) or r.get("state") not in live_states]
            for k in drop_keys:
                rentals.pop(k, None)
            removed += len(drop_keys)
            active_kept += len(rentals)
            save_fn = getattr(mod, "save_rentals", None)
            if callable(save_fn):
                save_fn()
            elif isinstance(getattr(mod, "RENTALS_PATH", None), str):
                _write_json_atomic(mod.RENTALS_PATH, rentals)

    # LOGS
    logs = getattr(mod, "LOGS", None)
    if isinstance(logs, list):
        supported = True
        with _lock_ctx(mod):
            removed += len(logs)
            logs.clear()
            st = getattr(mod, "_STATE", None)
            if isinstance(st, dict) and "daily_calls" in st:
                st["daily_calls"] = 0
            save_fn = getattr(mod, "save_logs", None)
            if callable(save_fn):
                save_fn()
            elif isinstance(getattr(mod, "LOGS_PATH", None), str):
                _write_json_atomic(mod.LOGS_PATH, logs)

    # _HISTORY deque (steam_guard_sender)
    hist = getattr(mod, "_HISTORY", None)
    has_code_hist = isinstance(hist, deque) or (hasattr(mod, "HISTORY_PATH") and callable(getattr(mod, "save_history", None)))
    if has_code_hist and isinstance(hist, (deque, list)):
        supported = True
        removed += len(hist)
        hist.clear()
        save_fn = getattr(mod, "save_history", None)
        if callable(save_fn):
            save_fn()
        elif isinstance(getattr(mod, "HISTORY_PATH", None), str):
            _write_json_atomic(mod.HISTORY_PATH, [])

    # EVENTS_PATH jsonl (steam_guard_sender)
    ev_path = getattr(mod, "EVENTS_PATH", None)
    if isinstance(ev_path, str) and ev_path:
        supported = True
        ev_lock = getattr(mod, "_EVENTS_LOCK", None)
        ctx = ev_lock if (ev_lock is not None and hasattr(ev_lock, "__enter__") and hasattr(ev_lock, "__exit__")) else nullcontext()
        with ctx:
            cnt = _count_file_lines(ev_path)
            if os.path.exists(ev_path):
                d = os.path.dirname(ev_path)
                if d:
                    os.makedirs(d, exist_ok=True)
                with open(ev_path, "w", encoding="utf-8"):
                    pass
            removed += cnt

    if not supported:
        return {"uuid": uuid, "name": getattr(p, "name", uuid), "ok": False, "removed": 0, "active_kept": 0, "error": "Плагин не поддерживает сброс статистики"}
    return {"uuid": uuid, "name": getattr(p, "name", uuid), "ok": True, "removed": removed, "active_kept": active_kept}


def summarize_plugins(cardinal) -> list[dict]:
    plugins = getattr(cardinal, "plugins", None) or {}
    items = [_inspect_plugin(uid, p) for uid, p in plugins.items()]
    items.sort(key=lambda x: (not x["supported"], not x["removable"], str(x["name"] or "").lower()))
    return items


def reset_plugins(cardinal, uuids: list[str]) -> dict:
    if not isinstance(uuids, list) or not uuids:
        raise ValueError("Выберите хотя бы один плагин.")
    clean = []
    seen = set()
    for u in uuids:
        s = str(u or "").strip()
        if s and s not in seen:
            seen.add(s)
            clean.append(s)
    if not clean:
        raise ValueError("Выберите хотя бы один плагин.")
    plugins = getattr(cardinal, "plugins", None) or {}
    results = []
    cleared = 0
    total_removed = 0
    for uid in clean:
        p = plugins.get(uid)
        if p is None:
            results.append({"uuid": uid, "name": uid, "ok": False, "removed": 0, "active_kept": 0, "error": "Плагин не найден"})
            continue
        try:
            r = _reset_one(uid, p, cardinal)
        except Exception as e:
            logger.debug("TRACEBACK", exc_info=True)
            r = {"uuid": uid, "name": getattr(p, "name", uid), "ok": False, "removed": 0, "active_kept": 0, "error": str(e)}
        results.append(r)
        if r.get("ok"):
            cleared += 1
            total_removed += int(r.get("removed") or 0)
            logger.info(f"Mini App: сброшена статистика плагина {r['name']} (удалено записей: {r['removed']}, активных оставлено: {r['active_kept']})")
    return {"ok": True, "cleared_plugins": cleared, "total_removed": total_removed, "results": results}
