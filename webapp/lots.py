"""
Управление своими лотами: список по играм, включение/выключение, цена, массовые изменения.

Список берётся со страниц «Мои предложения» каждой подкатегории (lots/<id>/trade) — там видны
и активные, и выключенные лоты. Изменения делаются так же, как в самом Cardinal:
get_lot_fields -> правка -> save_lot.

Цена в редакторе лота — это «ваша» цена (сколько получите вы). На витрине покупатель видит
цену с комиссией FunPay, поэтому массовые изменения считаются от цены из редактора.
"""
from __future__ import annotations

import copy
import json
import logging
import math
import os
import secrets
import threading
import time
from typing import TYPE_CHECKING

from FunPayAPI.common.enums import SubCategoryTypes

if TYPE_CHECKING:
    from cardinal import Cardinal

logger = logging.getLogger("FPC.webapp")

SUBCATS_PATH = "storage/cache/webapp_lot_subcategories.json"
CACHE_PATH = "storage/cache/webapp_lots_cache.json"
LIST_TTL = 300
PROFILE_TTL = 120            # раз во сколько секунд заглядывать в профиль на FunPay за новыми разделами с лотами
REQUEST_PAUSE = 0.6          # пауза между запросами к FunPay при массовых изменениях
MAX_BULK = 300


class LotsError(Exception):
    pass


class LotsService:
    def __init__(self, cardinal: Cardinal):
        self.crd = cardinal
        self._lock = threading.RLock()
        self._funpay_lock = threading.Lock()   # не больше одной «тяжёлой» операции с FunPay одновременно
        self._cache: tuple[float, dict] | None = None
        self._profile_subs: tuple[float, set[int]] | None = None   # разделы из свежего профиля FunPay
        self.jobs: dict[str, dict] = {}
        # Цена из редактора лота (то, что получает продавец) и коэффициент «цена на витрине / цена продавца»
        # по подкатегориям. Нужны, чтобы предпросмотр массовых изменений считался от правильной цены.
        self._my_price: dict[int, float] = {}
        self._list_price: dict[int, tuple[int, float]] = {}   # lot_id -> (subcategory_id, цена в списке)
        self._coef: dict[int, float] = {}
        self._calc_cache: dict[tuple[int, float], tuple[float, tuple]] = {}
        self._syncing = False
        self._sync_in_progress = False
        self._sync_done = 0
        self._sync_total = 0
        self._sync_needed = False
        self._sync_force_needed = False
        self._wake_event = threading.Event()
        self._local_patches: dict[int, dict] = {}
        self._demo = None
        try:
            from webapp import config as webapp_config
            if webapp_config.load().get("demo_lots"):
                from webapp.demo_lots import DemoAccount
                self._demo = DemoAccount()
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
        if not self.demo:
            disk = self._load_disk_cache()
            if disk is not None:
                self._cache = (0.0, disk)
            acc = getattr(self.crd, "account", None)
            if acc is not None and getattr(acc, "is_initiated", False):
                self._start_bg_refresh(force=False, delay=4.0, requeue=False)

    def _remember_fields(self, lot_id: int, my_price: float | None):
        if my_price is None:
            return
        self._my_price[lot_id] = my_price
        lp = self._list_price.get(lot_id)
        if lp and my_price > 0 and lp[1] > 0:
            self._coef[lp[0]] = lp[1] / my_price

    # ---------- подкатегории ----------
    # ---------- демо-режим ----------
    @property
    def demo(self) -> bool:
        return self._demo is not None

    def set_demo(self, enabled: bool):
        from webapp import config as webapp_config
        from webapp.demo_lots import DemoAccount
        if any(j["status"] == "running" for j in self.jobs.values()):
            raise LotsError("Сейчас идёт массовое изменение — дождитесь его окончания.")
        with self._lock:
            self._demo = DemoAccount() if enabled else None
            self._my_price.clear(); self._list_price.clear(); self._coef.clear(); self._calc_cache.clear()
            self._local_patches.clear()
            self._cache = None
        cfg = webapp_config.load()
        cfg["demo_lots"] = bool(enabled)
        webapp_config.save(cfg)
        if not enabled:
            disk = self._load_disk_cache()
            if disk is not None:
                with self._lock:
                    if self._cache is None:
                        self._cache = (0.0, disk)
            self._start_bg_refresh(force=False, requeue=False)

    def _acc(self):
        return self._demo or self.crd.account

    def _live_subcategories(self, force: bool = False) -> set[int]:
        """Разделы, где сейчас есть активные лоты, — из свежего профиля на FunPay.
        Профиль Cardinal загружается только при запуске, поэтому без этого лот в новом разделе
        (например, первый лот Telegram Stars) появлялся бы в приложении только после перезапуска."""
        with self._lock:
            cached = self._profile_subs
        if cached and not force and time.time() - cached[0] < PROFILE_TTL:
            return cached[1]
        acc = self.crd.account
        try:
            profile = acc.get_user(acc.id)
            ids = {int(sub.id) for sub in profile.get_sorted_lots(2).keys() if sub.type is SubCategoryTypes.COMMON}
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
            return cached[1] if cached else set()
        with self._lock:
            self._profile_subs = (time.time(), ids)
        return ids

    def _known_subcategories(self, fresh: bool = False) -> set[int]:
        if self._demo is not None:
            return self._demo.subcategory_ids()
        ids: set[int] = set(self._live_subcategories(force=fresh))
        if os.path.exists(SUBCATS_PATH):
            try:
                with open(SUBCATS_PATH, "r", encoding="utf-8") as f:
                    ids.update(int(i) for i in json.load(f))
            except (OSError, ValueError, TypeError):
                pass
        profile = self.crd.profile
        if profile is not None:
            try:
                for sub in profile.get_sorted_lots(2).keys():
                    if sub.type is SubCategoryTypes.COMMON:
                        ids.add(int(sub.id))
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
        with self._lock:
            if self._cache:
                for g in self._cache[1].get("games") or []:
                    for s in g.get("subcategories") or []:
                        sid = int(s.get("id") or 0)
                        if sid:
                            ids.add(sid)
        return ids

    def _remember_subcategories(self, ids: set[int]):
        os.makedirs(os.path.dirname(SUBCATS_PATH), exist_ok=True)
        with open(SUBCATS_PATH, "w", encoding="utf-8") as f:
            json.dump(sorted(ids), f)

    def add_subcategory(self, sub_id: int):
        """Пользователь может вручную добавить подкатегорию, где лежат только выключенные лоты."""
        if self.demo:
            raise LotsError("В демо-режиме разделы добавлять не нужно — выключите демо-режим.")
        acc = self._acc()
        sub = acc.get_subcategory(SubCategoryTypes.COMMON, sub_id)
        if sub is None:
            raise LotsError("Такой подкатегории нет на FunPay.")
        ids = self._known_subcategories()
        ids.add(sub_id)
        self._remember_subcategories(ids)
        with self._lock:
            if self._cache:
                self._cache = (0.0, self._cache[1])
        self._start_bg_refresh(force=True, requeue=True)

    # ---------- дисковый кэш и фоновое обновление ----------
    def _load_disk_cache(self) -> dict | None:
        if not os.path.exists(CACHE_PATH):
            return None
        try:
            with open(CACHE_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and isinstance(data.get("games"), list):
                for g in data["games"]:
                    for s in g.get("subcategories") or []:
                        sid = int(s.get("id") or 0)
                        for l in s.get("lots") or []:
                            lid = int(l.get("id") or 0)
                            if lid and sid and l.get("price") is not None:
                                self._list_price[lid] = (sid, float(l["price"]))
                data.setdefault("errors", [])
                data.setdefault("updated", 0)
                data["demo"] = False
                return data
        except (OSError, ValueError, TypeError):
            logger.debug("TRACEBACK", exc_info=True)
        return None

    def _save_disk_cache(self, data: dict) -> None:
        if self.demo or not isinstance(data, dict):
            return
        try:
            os.makedirs(os.path.dirname(CACHE_PATH), exist_ok=True)
            slim = {
                "games": data.get("games") or [],
                "errors": data.get("errors") or [],
                "updated": int(data.get("updated") or time.time()),
                "demo": False,
            }
            tmp = CACHE_PATH + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(slim, f, ensure_ascii=False)
            os.replace(tmp, CACHE_PATH)
        except OSError:
            logger.debug("TRACEBACK", exc_info=True)

    def _seed_from_profile(self) -> dict:
        """Быстрое начальное заполнение кэша из профиля Cardinal (без обхода всех подкатегорий)."""
        prof = getattr(self.crd, "curr_profile", None) or getattr(self.crd, "profile", None)
        if prof is None and not self.demo:
            acc = getattr(self.crd, "account", None)
            if acc is not None and getattr(acc, "is_initiated", False) and getattr(acc, "id", None):
                try:
                    prof = acc.get_user(acc.id)
                except Exception:
                    logger.debug("TRACEBACK", exc_info=True)
        games: dict[int, dict] = {}
        subs_map: dict[int, dict] = {}
        if prof is not None and hasattr(prof, "get_lots"):
            try:
                for l in prof.get_lots() or []:
                    sub = getattr(l, "subcategory", None)
                    if sub is None or getattr(sub, "type", None) is not SubCategoryTypes.COMMON:
                        continue
                    cat = sub.category
                    self._list_price[int(l.id)] = (int(sub.id), l.price)
                    g = games.setdefault(cat.id, {"id": cat.id, "name": cat.name, "position": getattr(cat, "position", 0), "subcategories": []})
                    if sub.id not in subs_map:
                        s_obj = {"id": sub.id, "name": sub.name, "lots": []}
                        subs_map[sub.id] = s_obj
                        g["subcategories"].append(s_obj)
                    subs_map[sub.id]["lots"].append({
                        "id": l.id,
                        "title": l.description or "Без названия",
                        "server": l.server, "side": l.side,
                        "price": l.price, "currency": str(l.currency),
                        "amount": l.amount, "auto": l.auto, "active": True,
                        "link": l.public_link,
                        "edit_link": f"https://funpay.com/lots/offerEdit?offer={l.id}",
                    })
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
        result = sorted(games.values(), key=lambda g: g["name"].lower())
        for g in result:
            g["subcategories"].sort(key=lambda s: s["name"].lower())
            all_lots = [l for s in g["subcategories"] for l in s["lots"]]
            g["total"] = len(all_lots)
            g["active"] = sum(1 for l in all_lots if l["active"])
        return {"games": result, "errors": [], "updated": int(time.time()), "demo": self.demo}

    def _apply_patch_to_data(self, data: dict, lot_id: int, *, price: float | None = None, active: bool | None = None) -> bool:
        hit = False
        for g in data.get("games") or []:
            for s in g.get("subcategories") or []:
                for l in s.get("lots") or []:
                    if int(l.get("id") or 0) == int(lot_id):
                        if active is not None:
                            l["active"] = bool(active)
                        if price is not None:
                            sub_id = int(s.get("id") or 0)
                            coef = self._coef.get(sub_id)
                            if coef:
                                l["price"] = round(float(price) * coef, 2)
                            l["my_price"] = price
                            l["my_price_exact"] = True
                        hit = True
            if hit:
                all_lots = [l for s in g.get("subcategories") or [] for l in s.get("lots") or []]
                g["total"] = len(all_lots)
                g["active"] = sum(1 for l in all_lots if l.get("active"))
        return hit

    def _remove_from_data(self, data: dict, lot_id: int) -> bool:
        hit = False
        for g in data.get("games") or []:
            for s in g.get("subcategories") or []:
                before = len(s.get("lots") or [])
                s["lots"] = [l for l in s.get("lots") or [] if int(l.get("id") or 0) != int(lot_id)]
                if len(s["lots"]) != before:
                    hit = True
            g["subcategories"] = [s for s in g.get("subcategories") or [] if s.get("lots")]
            all_lots = [l for s in g["subcategories"] for l in s.get("lots") or []]
            g["total"], g["active"] = len(all_lots), sum(1 for l in all_lots if l.get("active"))
        if hit:
            data["games"] = [g for g in data.get("games") or [] if g.get("total")]
        return hit

    def _patch_cached_lot(self, lot_id: int, *, price: float | None = None, active: bool | None = None) -> None:
        """Обновляет цену/активность лота прямо в памяти и на диске без сброса всего кэша."""
        snapshot = None
        lid = int(lot_id)
        with self._lock:
            if self._syncing:
                entry = self._local_patches.setdefault(lid, {})
                if not entry.get("deleted"):
                    if price is not None:
                        entry["price"] = price
                    if active is not None:
                        entry["active"] = bool(active)
            if not self._cache:
                return
            data = self._cache[1]
            if self._apply_patch_to_data(data, lid, price=price, active=active):
                data["updated"] = int(time.time())
                snapshot = copy.deepcopy(data)
        if snapshot is not None:
            self._save_disk_cache(snapshot)

    def _start_bg_refresh(self, force: bool = False, delay: float = 0.0, requeue: bool = False) -> None:
        if self.demo:
            return
        if delay <= 0:
            self._wake_event.set()
        with self._lock:
            if self._syncing:
                if self._sync_in_progress:
                    if force or requeue:
                        self._sync_needed = True
                if force:
                    self._sync_force_needed = True
                return
            self._syncing = True
            self._sync_in_progress = False
            self._sync_done = 0
            self._sync_total = 0
            self._sync_needed = False
            self._sync_force_needed = False
            self._local_patches.clear()
            if delay > 0:
                self._wake_event.clear()
        threading.Thread(
            target=self._bg_refresh_worker,
            args=(force, delay),
            daemon=True,
            name="webapp-lots-sync",
        ).start()

    def _bg_refresh_worker(self, force: bool, delay: float) -> None:
        try:
            if delay > 0:
                self._wake_event.wait(delay)
            self._wake_event.clear()
            with self._lock:
                cur_force = force or self._sync_force_needed
                self._sync_force_needed = False
                self._sync_needed = False
                self._sync_in_progress = True
            while True:
                if self.demo:
                    break
                fresh = self._load(fresh=cur_force)
                with self._lock:
                    for lid, patch in list(self._local_patches.items()):
                        if patch.get("deleted"):
                            self._remove_from_data(fresh, lid)
                        else:
                            self._apply_patch_to_data(fresh, lid, price=patch.get("price"), active=patch.get("active"))
                    self._local_patches.clear()
                    self._cache = (time.time(), fresh)
                    disk_snap = copy.deepcopy(fresh)
                    again = self._sync_needed
                    next_force = self._sync_force_needed
                    self._sync_needed = False
                    self._sync_force_needed = False
                    if not again:
                        self._sync_in_progress = False
                self._save_disk_cache(disk_snap)
                if not again:
                    break
                cur_force = next_force
                time.sleep(1.0)
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
        finally:
            with self._lock:
                self._syncing = False
                self._sync_in_progress = False
                self._sync_needed = False
                self._sync_force_needed = False

    # ---------- список ----------
    def invalidate(self):
        with self._lock:
            self._cache = None

    def mark_stale(self) -> None:
        """Список устарел (например, пришёл заказ): мгновенно запускаем фоновое обновление."""
        with self._lock:
            if self._cache:
                self._cache = (0.0, self._cache[1])
        if not self.demo:
            self._start_bg_refresh(force=False, requeue=True)

    def _raise_state(self) -> tuple[bool, dict, dict, float]:
        if self.demo:
            return (True, {}, {}, 0.0)
        auto_raise = False
        try:
            cfg = getattr(self.crd, "MAIN_CFG", None)
            if cfg is not None and "FunPay" in cfg:
                auto_raise = bool(cfg["FunPay"].getboolean("autoRaise"))
        except Exception:
            auto_raise = False
        raise_time = dict(getattr(self.crd, "raise_time", None) or {})
        raised_time = dict(getattr(self.crd, "raised_time", None) or {})
        acc = getattr(self.crd, "account", None)
        last_429 = float(getattr(acc, "last_429_err_time", 0) or 0)
        now = time.time()
        cooldown_until = (last_429 + 35.0) if (last_429 > 0 and now - last_429 < 35.0) else 0.0
        return (auto_raise, raise_time, raised_time, cooldown_until)

    def _game_raise_info(self, game_id: int | None, auto_raise: bool, raise_time: dict,
                         raised_time: dict, cooldown_until: float, *, demo_idx: int = 0) -> dict:
        if self.demo:
            now_i = int(time.time())
            return {"next_raise": now_i + 840 + demo_idx * 1950, "last_raise": now_i - 2700}
        if game_id is None:
            return {"next_raise": None, "last_raise": None}
        gid = int(game_id)
        raw_next = raise_time.get(gid)
        if raw_next is None:
            raw_next = raise_time.get(str(gid))
        raw_last = raised_time.get(gid)
        if raw_last is None:
            raw_last = raised_time.get(str(gid))
        if raw_next is not None:
            next_val = int(round(max(float(raw_next), cooldown_until)))
        elif cooldown_until > 0:
            next_val = int(round(cooldown_until))
        else:
            next_val = None
        last_val = int(round(float(raw_last))) if raw_last else None
        return {"next_raise": next_val, "last_raise": last_val}

    def _game_of(self, lot_id: int) -> int | None:
        target = int(lot_id)
        with self._lock:
            entry = self._cache
            if not entry:
                return None
            for g in entry[1].get("games") or []:
                for s in g.get("subcategories") or []:
                    for l in s.get("lots") or []:
                        if int(l.get("id") or 0) == target:
                            return int(g["id"]) if g.get("id") is not None else None
        return None

    def _with_prices(self, cached: dict, *, is_stale: bool = False) -> dict:
        auto_raise, raise_time, raised_time, cooldown_until = self._raise_state()
        with self._lock:
            games_copy = []
            for idx, g in enumerate(cached.get("games") or []):
                subs_copy = []
                for s in g.get("subcategories") or []:
                    sid = s["id"]
                    lots_copy = [
                        {**l, **self._my_price_info(l["id"], sid, l["price"])}
                        for l in s.get("lots") or []
                    ]
                    subs_copy.append({**s, "lots": lots_copy})
                r_info = self._game_raise_info(
                    g.get("id"), auto_raise, raise_time, raised_time, cooldown_until, demo_idx=idx
                )
                games_copy.append({**g, **r_info, "subcategories": subs_copy})
            syncing = self._syncing
            sync_done = self._sync_done
            sync_total = self._sync_total
        return {
            **cached,
            "games": games_copy,
            "syncing": syncing,
            "sync_done": sync_done,
            "sync_total": sync_total,
            "stale": is_stale,
            "auto_raise": auto_raise,
            "server_time": int(time.time()),
        }

    def list(self, refresh: bool = False) -> dict:
        if self.demo:
            with self._lock:
                cached = self._cache[1] if (not refresh and self._cache and time.time() - self._cache[0] < LIST_TTL) else None
            if cached is None:
                cached = self._load(fresh=refresh)
                with self._lock:
                    self._cache = (time.time(), cached)
            return self._with_prices(cached, is_stale=False)

        with self._lock:
            entry = self._cache
        if entry is None:
            seeded = self._seed_from_profile()
            with self._lock:
                if self._cache is None:
                    self._cache = (0.0, seeded)
                entry = self._cache
        ts, cached = entry
        is_stale = bool(refresh) or (time.time() - ts >= LIST_TTL)
        if is_stale:
            self._start_bg_refresh(force=bool(refresh), requeue=bool(refresh))
        return self._with_prices(cached, is_stale=is_stale)

    def flat_lots(self, refresh: bool = False) -> tuple[list[dict], bool]:
        """Плоский список ВСЕХ лотов из кэша (активных и выключенных) для плагинов."""
        data = self.list(refresh=refresh)
        out: list[dict] = []
        for g in data.get("games") or []:
            gname = str(g.get("name") or "")
            for s in g.get("subcategories") or []:
                sname = str(s.get("name") or "")
                sid = int(s.get("id") or 0)
                for l in s.get("lots") or []:
                    lid = str(l.get("id") or "")
                    if not lid:
                        continue
                    out.append({
                        "id": lid,
                        "title": str(l.get("title") or "").strip(),
                        "game": gname,
                        "sub": sname,
                        "sub_id": sid,
                        "price": l.get("price"),
                        "currency": str(l.get("currency") or ""),
                        "active": bool(l.get("active", True)),
                    })
        return out, bool(data.get("syncing"))

    def _load(self, fresh: bool = False) -> dict:
        acc = self._acc()
        sub_ids = sorted(self._known_subcategories(fresh=fresh))
        prev_by_sub: dict[int, tuple[dict, dict]] = {}
        with self._lock:
            if self._cache:
                for g in self._cache[1].get("games") or []:
                    g_meta = {"id": g["id"], "name": g["name"], "position": g.get("position", 0)}
                    for s in g.get("subcategories") or []:
                        prev_by_sub[int(s["id"])] = (g_meta, copy.deepcopy(s))
            self._sync_total = len(sub_ids)
            self._sync_done = 0
        games: dict[int, dict] = {}
        errors = []
        still_used = set()
        for idx, sub_id in enumerate(sub_ids):
            if idx > 0 and not self.demo:
                time.sleep(0.45)
            got_429 = False
            try:
                with self._funpay_lock:
                    before_429 = float(getattr(acc, "last_429_err_time", 0) or 0)
                    lots = acc.get_my_subcategory_lots(sub_id)
                    got_429 = (not self.demo and float(getattr(acc, "last_429_err_time", 0) or 0) > before_429)
            except Exception as e:
                logger.debug("TRACEBACK", exc_info=True)
                errors.append(f"подкатегория {sub_id}: {e.__class__.__name__}")
                if sub_id in prev_by_sub:
                    g_meta, prev_s = prev_by_sub[sub_id]
                    game = games.setdefault(g_meta["id"], {**g_meta, "subcategories": []})
                    game["subcategories"].append(prev_s)
                    still_used.add(sub_id)
                with self._lock:
                    self._sync_done = idx + 1
                continue
            if got_429:
                time.sleep(3.0)
            with self._lock:
                self._sync_done = idx + 1
            if not lots:
                continue
            still_used.add(sub_id)
            sub = lots[0].subcategory
            cat = sub.category
            with self._lock:
                for l in lots:
                    self._list_price[int(l.id)] = (int(sub.id), l.price)
            game = games.setdefault(cat.id, {"id": cat.id, "name": cat.name, "position": getattr(cat, "position", 0),
                                              "subcategories": []})
            game["subcategories"].append({
                "id": sub.id, "name": sub.name,
                "lots": [{
                    "id": l.id,
                    "title": l.description or "Без названия",
                    "server": l.server, "side": l.side,
                    "price": l.price, "currency": str(l.currency),
                    "amount": l.amount, "auto": l.auto, "active": l.active,
                    "link": l.public_link,
                    "edit_link": f"https://funpay.com/lots/offerEdit?offer={l.id}",
                } for l in lots],
            })
        if still_used and not self.demo:
            self._remember_subcategories(set(sub_ids))
        result = sorted(games.values(), key=lambda g: g["name"].lower())
        for g in result:
            g["subcategories"].sort(key=lambda s: s["name"].lower())
            all_lots = [l for s in g["subcategories"] for l in s["lots"]]
            g["total"] = len(all_lots)
            g["active"] = sum(1 for l in all_lots if l["active"])
        return {"games": result, "errors": errors, "updated": int(time.time()), "demo": self.demo}

    def _my_price_info(self, lot_id: int, sub_id: int, list_price: float) -> dict:
        coef = round(self._coef[sub_id], 4) if sub_id in self._coef else None
        if lot_id in self._my_price:
            return {"my_price": self._my_price[lot_id], "my_price_exact": True, "coef": coef}
        if sub_id in self._coef:
            return {"my_price": round(list_price / self._coef[sub_id], 2), "my_price_exact": False, "coef": coef}
        return {"my_price": None, "my_price_exact": False, "coef": coef}

    def _calc_raw(self, sub_id: int, seller_price: float) -> tuple[float | None, str, list[dict], bool]:
        sub_id = int(sub_id)
        sp = round(float(seller_price), 2)
        key = (sub_id, sp)
        now = time.time()
        with self._lock:
            cached = self._calc_cache.get(key)
        if cached and now - cached[0] < 120:
            return cached[1]
        try:
            acc = self._acc()
            res = acc.calc(SubCategoryTypes.COMMON, subcategory_id=sub_id, price=sp)
            buyer, cur, methods = _extract_buyer(res, expected_cur=getattr(acc, "currency", None), seller_price=sp)
            if buyer and buyer >= sp * 0.99 and sp > 0:
                val = (round(float(buyer), 2), cur or "₽", methods, False)
                with self._lock:
                    self._coef[sub_id] = float(buyer) / sp
                    if len(self._calc_cache) >= 200:
                        self._calc_cache.clear()
                    self._calc_cache[key] = (now, val)
                return val
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
        with self._lock:
            coef = self._coef.get(sub_id, 1.13)
        fallback_cur = _norm_currency(getattr(self._acc(), "currency", None)) or "₽"
        return (round(sp * coef, 2), fallback_cur, [], True)

    def calc_price(self, *, subcategory_id: int | None = None, lot_id: int | None = None,
                   price: float, mode: str = "seller", use_lock: bool = True) -> dict:
        validate_price(price)
        if mode not in ("seller", "buyer"):
            raise LotsError("Некорректный режим расчёта.")
        sub_id = int(subcategory_id) if subcategory_id else None
        if not sub_id and lot_id:
            sub_id = self._sub_of(int(lot_id))
        if not sub_id and lot_id:
            lp = self._list_price.get(int(lot_id))
            if lp:
                sub_id = int(lp[0])
        if not sub_id and lot_id:
            if use_lock:
                with self._funpay_lock:
                    lf = self._acc().get_lot_fields(int(lot_id))
            else:
                lf = self._acc().get_lot_fields(int(lot_id))
            sub_id = int(lf.subcategory.id) if getattr(lf, "subcategory", None) else None
        if not sub_id:
            raise LotsError("Не удалось определить раздел лота.")

        if mode == "seller":
            seller = round(float(price), 2)
            buyer, cur, methods, approx = self._calc_raw(sub_id, seller)
        else:
            target_buyer = round(float(price), 2)
            with self._lock:
                known_coef = self._coef.get(sub_id)
            if known_coef and known_coef > 1.0:
                s1 = max(0.01, min(target_buyer, round(target_buyer / known_coef, 2)))
                b1, cur, methods, approx = self._calc_raw(sub_id, s1)
            else:
                b0, cur0, methods0, approx0 = self._calc_raw(sub_id, target_buyer)
                ratio = (b0 / target_buyer) if (b0 and b0 >= target_buyer * 0.99) else 1.13
                s1 = max(0.01, min(target_buyer, round(target_buyer / max(1.0, ratio), 2)))
                if approx0:
                    b1, cur, methods, approx = target_buyer, cur0, methods0, True
                else:
                    b1, cur, methods, approx = self._calc_raw(sub_id, s1)
            if not approx and b1 and b1 >= s1 * 0.99 and abs(b1 - target_buyer) > 0.02:
                s2 = max(0.01, min(target_buyer, round(s1 * target_buyer / b1, 2)))
                if abs(s2 - s1) >= 0.01:
                    b2, cur2, methods2, approx2 = self._calc_raw(sub_id, s2)
                    seller, buyer, cur, methods, approx = (
                        s2, (b2 if (b2 and b2 >= s2 * 0.99) else target_buyer), (cur2 or cur), (methods2 or methods), approx2
                    )
                else:
                    seller, buyer = s1, b1
            else:
                seller, buyer = s1, (b1 if (b1 and b1 >= s1 * 0.99) else target_buyer)

        return {
            "subcategory_id": int(sub_id),
            "seller_price": round(float(seller), 2),
            "buyer_price": round(float(buyer), 2),
            "commission_pct": round((buyer / seller - 1) * 100, 1) if (seller and buyer and seller > 0) else None,
            "currency": cur or "₽",
            "methods": methods,
            "approx": bool(approx),
        }

    def find(self, lot_id: int) -> dict | None:
        for g in self.list()["games"]:
            for s in g["subcategories"]:
                for l in s["lots"]:
                    if l["id"] == lot_id:
                        return {**l, "game": g["name"], "subcategory": s["name"]}
        return None

    # ---------- один лот ----------
    def details(self, lot_id: int) -> dict:
        with self._funpay_lock:
            lf = self._acc().get_lot_fields(lot_id)
        self._remember_fields(lot_id, lf.price)
        buyer_price, _, methods = _extract_buyer(lf.calc_result, expected_cur=lf.currency, seller_price=lf.price)
        if buyer_price is None:
            lp = self._list_price.get(lot_id)
            if lp:
                buyer_price = lp[1]
        sub_id = int(lf.subcategory.id) if lf.subcategory else self._sub_of(lot_id)
        if sub_id and lf.price and buyer_price and lf.price > 0 and buyer_price > 0:
            self._coef[int(sub_id)] = buyer_price / lf.price
        game_id = (
            int(lf.subcategory.category.id)
            if lf.subcategory and getattr(lf.subcategory, "category", None)
            else self._game_of(lot_id)
        )
        auto_raise, raise_time, raised_time, cooldown_until = self._raise_state()
        r_info = self._game_raise_info(game_id, auto_raise, raise_time, raised_time, cooldown_until)
        return {
            "id": lot_id, "title": lf.title_ru or lf.title_en, "price": lf.price, "currency": str(lf.currency),
            "active": lf.active, "amount": lf.amount, "buyer_prices": methods, "buyer_price": buyer_price,
            "subcategory_id": sub_id,
            "subcategory": lf.subcategory.name if lf.subcategory else None,
            "game": lf.subcategory.category.name if lf.subcategory else None,
            "game_id": game_id,
            "auto_raise": auto_raise,
            "next_raise": r_info["next_raise"],
            "last_raise": r_info["last_raise"],
            "server_time": int(time.time()),
        }

    def _apply(self, lot_id: int, *, price: float | None = None, active: bool | None = None,
               price_fn=None, price_mode: str = "seller", buyer_calc_cache: dict | None = None) -> tuple[float | None, float | None, bool]:
        """Меняет один лот. Возвращает (старая цена, новая цена, активен)."""
        acc = self._acc()
        last_error = None
        for attempt in range(3):
            try:
                lf = acc.get_lot_fields(lot_id)
                old = lf.price
                self._remember_fields(lot_id, old)
                changed = False
                if price_fn is not None:
                    if price_mode == "buyer":
                        sub_id = int(lf.subcategory.id) if lf.subcategory else self._sub_of(lot_id)
                        cur_buyer, _, _ = _extract_buyer(lf.calc_result, expected_cur=lf.currency, seller_price=old)
                        if cur_buyer is None:
                            lp = self._list_price.get(lot_id)
                            cur_buyer = lp[1] if lp else None
                        if cur_buyer is None and old is not None:
                            coef = self._coef.get(sub_id, 1.13) if sub_id else 1.13
                            cur_buyer = round(old * coef, 2)
                        target_buyer = price_fn(cur_buyer)
                        cache_key = (int(sub_id or 0), round(float(target_buyer), 2))
                        if buyer_calc_cache is not None and cache_key in buyer_calc_cache:
                            price = buyer_calc_cache[cache_key]
                        else:
                            res = self.calc_price(subcategory_id=sub_id, lot_id=lot_id, price=target_buyer,
                                                  mode="buyer", use_lock=False)
                            price = res["seller_price"]
                            if buyer_calc_cache is not None:
                                buyer_calc_cache[cache_key] = price
                        validate_price(price)
                    else:
                        price = price_fn(old)
                if price is not None and (old is None or abs(price - old) > 1e-9):
                    lf.price = price
                    changed = True
                if active is not None and lf.active != active:
                    lf.active = active
                    changed = True
                if changed:
                    acc.save_lot(lf)
                if lf.price is not None:
                    self._my_price[lot_id] = lf.price
                return old, lf.price, lf.active
            except LotsError:
                raise
            except Exception as e:
                last_error = e
                logger.debug("TRACEBACK", exc_info=True)
                if e.__class__.__name__ in ("LotParsingError", "LotSavingError"):
                    break
                time.sleep(1.5)
        raise LotsError(_error_text(last_error))

    def update_one(self, lot_id: int, price: float | None = None, active: bool | None = None) -> dict:
        if price is not None:
            validate_price(price)
        with self._funpay_lock:
            old, new, act = self._apply(lot_id, price=price, active=active)
        self._patch_cached_lot(lot_id, price=new, active=act)
        return {"id": lot_id, "old_price": old, "price": new, "active": act}

    # ---------- удаление ----------
    def _delete(self, lot_id: int) -> None:
        """
        Удаляет лот на FunPay. Вызывать под _funpay_lock.
        Делаем как браузер: берём всю форму лота из редактора и отправляем её с пометкой deleted=1.
        Потом проверяем по списку лотов раздела, что лот правда пропал; если нет — пробуем короткий способ FunPayAPI.
        """
        acc = self._acc()
        sub_id = self._sub_of(lot_id)
        last_error = None
        for way in ("form", "short"):
            for attempt in range(3):
                try:
                    if way == "form":
                        lf = acc.get_lot_fields(lot_id)
                        lf.edit_fields({"deleted": "1"})
                        acc.save_lot(lf)
                    else:
                        acc.delete_lot(lot_id)
                    last_error = None
                    break
                except Exception as e:
                    last_error = e
                    logger.debug("TRACEBACK", exc_info=True)
                    if e.__class__.__name__ in ("LotParsingError", "LotSavingError"):
                        break                       # FunPay ответил отказом — повторять так же бессмысленно
                    time.sleep(1.5)
            gone = self._is_gone(acc, lot_id, sub_id)
            if gone:
                self._forget(lot_id)
                logger.info(f"Mini App: лот {lot_id} удалён ({'форма редактора' if way == 'form' else 'короткий запрос'}).")
                return
            if gone is None and last_error is None:
                # проверить не удалось (FunPay не ответил), но FunPay принял запрос без ошибок — считаем удалённым
                self._forget(lot_id)
                return
            logger.warning(f"Mini App: лот {lot_id} не удалился способом «{way}»"
                           + (f": {_error_text(last_error)}" if last_error else " (FunPay ответил «ок», но лот на месте)."))
        if last_error is not None and last_error.__class__.__name__ in ("LotParsingError", "LotSavingError"):
            raise LotsError(_error_text(last_error).replace("FunPay не принял изменения", "FunPay не дал удалить лот"))
        if last_error is not None:
            raise LotsError(_error_text(last_error))
        raise LotsError("FunPay не удалил лот. Удалите его на сайте FunPay: «Редактировать» → «Удалить».")

    def _sub_of(self, lot_id: int) -> int | None:
        with self._lock:
            if self._cache:
                for g in self._cache[1]["games"]:
                    for s in g["subcategories"]:
                        if any(l["id"] == lot_id for l in s["lots"]):
                            return s["id"]
        return None

    def _is_gone(self, acc, lot_id: int, sub_id: int | None) -> bool | None:
        """True — лота больше нет в списке своих лотов раздела, False — он там, None — проверить не удалось."""
        if sub_id is None:
            return None
        try:
            return all(int(l.id) != lot_id for l in acc.get_my_subcategory_lots(sub_id))
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
            return None

    def _forget(self, lot_id: int) -> None:
        """Убрать удалённый лот из памяти и из списка, чтобы он сразу пропал в приложении."""
        snapshot = None
        lid = int(lot_id)
        with self._lock:
            self._my_price.pop(lid, None)
            self._list_price.pop(lid, None)
            if self._syncing:
                self._local_patches[lid] = {"deleted": True}
            if self._cache:
                if self._remove_from_data(self._cache[1], lid):
                    self._cache[1]["updated"] = int(time.time())
                    snapshot = copy.deepcopy(self._cache[1])
        if snapshot is not None:
            self._save_disk_cache(snapshot)

    def delete_one(self, lot_id: int) -> dict:
        with self._funpay_lock:
            self._delete(lot_id)
        return {"id": lot_id, "deleted": True}

    # ---------- копия лота ----------
    def copy_info(self, lot_id: int) -> dict:
        """Что можно поменять в копии: название и цена."""
        with self._funpay_lock:
            lf = self._acc().get_lot_fields(lot_id)
        self._remember_fields(lot_id, lf.price)
        buyer_price, _, methods = _extract_buyer(lf.calc_result, expected_cur=lf.currency, seller_price=lf.price)
        if buyer_price is None:
            lp = self._list_price.get(lot_id)
            if lp:
                buyer_price = lp[1]
        sub_id = int(lf.subcategory.id) if lf.subcategory else self._sub_of(lot_id)
        if sub_id and lf.price and buyer_price and lf.price > 0 and buyer_price > 0:
            self._coef[int(sub_id)] = buyer_price / lf.price
        return {"id": lot_id, "title": lf.title_ru or "", "has_title": "fields[summary][ru]" in lf.fields,
                "price": lf.price, "buyer_price": buyer_price, "buyer_prices": methods,
                "currency": str(lf.currency), "subcategory_id": sub_id,
                "auto_delivery": bool(lf.auto_delivery), "secrets": len(lf.secrets)}

    def copy(self, lot_id: int, title: str | None = None, price: float | None = None, active: bool = False) -> dict:
        """Создаёт новый лот с теми же полями. Товары встроенной автовыдачи FunPay не копируются —
        иначе один и тот же товар продавался бы дважды."""
        from FunPayAPI.types import LotFields
        if price is not None:
            validate_price(price)
        acc = self._acc()
        with self._funpay_lock:
            try:
                lf = acc.get_lot_fields(lot_id)
            except Exception as e:
                logger.debug("TRACEBACK", exc_info=True)
                raise LotsError(_error_text(e))
            fields = dict(lf.fields)
            for k in ("offer_id", "deleted"):
                fields.pop(k, None)
            new = LotFields(0, fields, lf.subcategory, lf.currency, lf.calc_result)
            new.secrets = []
            if lf.auto_delivery:
                new.amount = 0  # товары встроенной автовыдачи остались у старого лота
            if title is not None and "fields[summary][ru]" in fields:
                title = " ".join(str(title).split())
                if not title:
                    raise LotsError("Название не может быть пустым.")
                new.title_ru = title[:250]
            if price is not None:
                new.price = price
            new.active = bool(active)
            try:
                acc.save_lot(new)
            except Exception as e:
                logger.debug("TRACEBACK", exc_info=True)
                raise LotsError(_error_text(e))
        self.mark_stale()
        return {"ok": True, "active": bool(active)}

    # ---------- массовые изменения ----------
    def start_bulk(self, lot_ids: list[int], op: dict, user_id: int) -> str:
        if not lot_ids:
            raise LotsError("Не выбрано ни одного лота.")
        if len(lot_ids) > MAX_BULK:
            raise LotsError(f"За раз можно изменить не больше {MAX_BULK} лотов.")
        if any(j["status"] == "running" for j in self.jobs.values()):
            raise LotsError("Уже идёт другое массовое изменение — дождитесь его окончания.")
        price_mode = op.get("price_mode") or "seller"
        if price_mode not in ("seller", "buyer"):
            raise LotsError("Некорректный режим цены.")
        price_fn, active = (None, None) if op.get("kind") == "delete" else build_operation(op)
        job_id = secrets.token_hex(8)
        job = {"id": job_id, "status": "running", "total": len(lot_ids), "done": 0, "ok": 0, "failed": 0,
               "results": [], "started": int(time.time()), "op": op}
        self.jobs[job_id] = job
        threading.Thread(target=self._run_bulk, args=(job, lot_ids, price_fn, active, user_id),
                         daemon=True, name=f"lots-bulk-{job_id}").start()
        return job_id

    def _run_bulk(self, job: dict, lot_ids: list[int], price_fn, active, user_id: int):
        logger.info(f"Mini App: {user_id} запустил массовое изменение {len(lot_ids)} лотов ({job['op']}).")
        price_mode = job["op"].get("price_mode") or "seller"
        buyer_calc_cache: dict[tuple[int, float], float] = {}
        with self._funpay_lock:
            for lot_id in lot_ids:
                item = {"id": lot_id}
                try:
                    if job["op"].get("kind") == "delete":
                        self._delete(lot_id)
                        item.update(ok=True, deleted=True)
                    else:
                        old, new, act = self._apply(lot_id, price_fn=price_fn, active=active,
                                                    price_mode=price_mode, buyer_calc_cache=buyer_calc_cache)
                        self._patch_cached_lot(lot_id, price=new, active=act)
                        item.update(ok=True, old_price=old, price=new, active=act)
                    job["ok"] += 1
                except Exception as e:
                    item.update(ok=False, error=str(e))
                    job["failed"] += 1
                job["results"].append(item)
                job["done"] += 1
                time.sleep(REQUEST_PAUSE)
        job["status"] = "finished"
        job["finished"] = int(time.time())
        self.mark_stale()
        logger.info(f"Mini App: массовое изменение завершено: успешно {job['ok']}, с ошибкой {job['failed']}.")
        # чистим старые задачи
        for k in [k for k, j in self.jobs.items() if j["status"] == "finished" and time.time() - j.get("finished", 0) > 3600]:
            self.jobs.pop(k, None)


def _norm_currency(cur) -> str:
    if cur is None:
        return ""
    s = str(cur).strip().upper()
    if not s or "UNKNOWN" in s or s == "¤":
        return ""
    if "USD" in s or "$" in s:
        return "$"
    if "EUR" in s or "€" in s:
        return "€"
    if "RUB" in s or "₽" in s:
        return "₽"
    return ""


def _extract_buyer(calc_res, expected_cur=None, seller_price: float | None = None) -> tuple[float | None, str, list[dict]]:
    if not calc_res:
        return None, _norm_currency(expected_cur) or "₽", []
    target_cur = _norm_currency(getattr(calc_res, "account_currency", None)) or _norm_currency(expected_cur)
    all_methods = []
    for m in (getattr(calc_res, "methods", None) or []):
        mp_val = float(getattr(m, "price", 0) or 0)
        if mp_val <= 0:
            continue
        m_cur_raw = getattr(m, "currency", None)
        m_cur = _norm_currency(m_cur_raw) or str(m_cur_raw or "")
        all_methods.append({"name": m.name, "price": mp_val, "currency": m_cur})

    if target_cur:
        same_cur = [m for m in all_methods if _norm_currency(m["currency"]) == target_cur]
    else:
        same_cur = []

    if not same_cur and seller_price and seller_price > 0:
        same_cur = [m for m in all_methods if m["price"] >= seller_price * 0.99]
    elif not same_cur and not target_cur:
        same_cur = list(all_methods)

    sp = float(seller_price) if (seller_price is not None and seller_price > 0) else 0.0
    min_p = getattr(calc_res, "min_price_with_commission", None)
    min_p_cur = _norm_currency(getattr(calc_res, "min_price_currency", None))
    buyer = None
    if min_p is not None and float(min_p) > 0:
        mp_v = float(min_p)
        cur_ok = (not target_cur) or (not min_p_cur) or (min_p_cur == target_cur)
        val_ok = (sp <= 0) or (mp_v >= sp * 0.99)
        if cur_ok and val_ok:
            buyer = mp_v
    if buyer is None:
        positive = [m["price"] for m in same_cur if (sp <= 0 or m["price"] >= sp * 0.99)]
        buyer = min(positive) if positive else None

    out_cur = target_cur or (same_cur[0]["currency"] if same_cur and same_cur[0].get("currency") else "₽")
    return buyer, out_cur, same_cur


def validate_price(price: float):
    if not isinstance(price, (int, float)) or math.isnan(price) or math.isinf(price):
        raise LotsError("Некорректная цена.")
    if price <= 0:
        raise LotsError("Цена должна быть больше нуля.")
    if price > 10_000_000:
        raise LotsError("Слишком большая цена.")


def _round(value: float, mode: str) -> float:
    if mode == "int":
        return float(max(1, round(value)))
    if mode == "9":       # «красивые» цены, заканчиваются на 9: 152 -> 159, 1000 -> 1009
        v = max(1, math.ceil(value))
        return float(v - v % 10 + 9 if v >= 10 else v)
    return round(value, 2)


def build_operation(op: dict):
    """
    op = {"kind": "set"|"percent"|"add"|"activate"|"deactivate", "value": число, "round": "2"|"int"|"9"}
    Возвращает (функция новой цены или None, active или None).
    """
    kind = op.get("kind")
    rounding = op.get("round") or "2"
    if kind == "activate":
        return None, True
    if kind == "deactivate":
        return None, False
    try:
        value = float(str(op.get("value")).replace(",", "."))
    except (TypeError, ValueError):
        raise LotsError("Укажите число.")
    if math.isnan(value) or math.isinf(value):
        raise LotsError("Укажите число.")

    if kind == "set":
        validate_price(value)
        new = _round(value, rounding)
        return (lambda old: new), None
    if kind == "percent":
        if value <= -95 or value > 1000:
            raise LotsError("Процент должен быть от −95 до 1000.")

        def fn(old):
            if old is None:
                raise LotsError("У лота нет цены.")
            new = _round(old * (1 + value / 100), rounding)
            validate_price(new)
            return new
        return fn, None
    if kind == "add":
        def fn(old):
            if old is None:
                raise LotsError("У лота нет цены.")
            new = _round(old + value, rounding)
            validate_price(new)
            return new
        return fn, None
    raise LotsError("Неизвестная операция.")


def _error_text(e: Exception | None) -> str:
    if e is None:
        return "Неизвестная ошибка"
    name = e.__class__.__name__
    if name == "LotParsingError":
        return "Лот не найден на FunPay"
    if name == "LotSavingError":
        errors = getattr(e, "errors", None) or {}
        msg = getattr(e, "error_message", None) or ""
        details = "; ".join(f"{v}" for v in errors.values()) if isinstance(errors, dict) else ""
        return f"FunPay не принял изменения{': ' + (details or msg) if (details or msg) else ''}"
    return f"Ошибка связи с FunPay ({name})"
