"""
HTTP-сервер Mini App: отдаёт фронтенд (webapp/static) и JSON API.
Работает в отдельном потоке внутри Cardinal, слушает только 127.0.0.1 — снаружи доступен через туннель.
"""
from __future__ import annotations

import base64
import datetime
import json
import logging
import mimetypes
import os
import re
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import TYPE_CHECKING, Any, Callable
from urllib.parse import urlparse, parse_qs

from http.cookies import SimpleCookie

from webapp import plugin_api, plus_updater, sessions
from webapp import version as plus_version
from webapp.auth import AuthError, validate_init_data
from webapp.lots import LotsError, LotsService
from webapp.chats import ChatError, ChatsService
from webapp.stock import StockError, StockService
from webapp.sales import SalesHistory, summarize
from webapp.automation import AutomationService
from webapp.audit import Audit
from webapp.guard import Guard
from webapp.inbox import Inbox
from webapp.reviews import Reviews, ReviewError
from webapp.business import Business
from webapp.schedule import Schedule
from webapp import backup as backup_mod

if TYPE_CHECKING:
    from cardinal import Cardinal

logger = logging.getLogger("FPC.webapp")

STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
MAX_BODY = 1024 * 1024
MAX_BACKUP_BODY = 90 * 1024 * 1024   # резервная копия приходит файлом в base64
BACKUP_ROUTES = ("/api/backup/restore", "/api/backup/inspect")

# Встроенные переключатели Cardinal, которые можно менять из приложения: (секция, опция, название, описание)
CORE_TOGGLES = [
    ("Автоматизация", [
        ("FunPay", "autoRaise", "Автоподнятие лотов", ""),
        ("FunPay", "autoResponse", "Автоответчик", "Ответы на команды покупателей"),
        ("FunPay", "autoDelivery", "Автовыдача", "Выдача товара после оплаты"),
        ("FunPay", "multiDelivery", "Мультивыдача", "Несколько товаров в одном заказе"),
        ("FunPay", "autoRestore", "Восстановление лотов", "Включать лоты обратно после продажи"),
        ("FunPay", "autoDisable", "Деактивация лотов", "Выключать лоты, когда закончились товары"),
    ]),
    ("Сообщения", [
        ("Greetings", "sendGreetings", "Приветствие", "Приветственное сообщение новым покупателям"),
        ("Greetings", "onlyNewChats", "Только новые чаты", "Приветствовать только тех, кто пишет впервые"),
        ("OrderConfirm", "sendReply", "Ответ на подтверждение", "Сообщение после подтверждения заказа"),
        ("CardinalPlus", "confirmReminder", "Напоминание подтвердить заказ", "Если покупатель долго не подтверждает заказ"),
        ("CardinalPlus", "autoTicket", "Тикет в поддержку", "Попросить FunPay подтвердить заказы, которые покупатели забыли подтвердить"),
        ("FunPay", "keepSentMessagesUnread", "Не читать чаты", "Оставлять сообщения непрочитанными"),
        ("FunPay", "oldMsgGetMode", "Старый режим сообщений",
         "Не включайте без причины: плагины перестают получать сообщения покупателей, а уведомления о сообщениях приходят только по непрочитанным чатам"),
    ]),
    ("Контроль и уведомления", [
        ("CardinalPlus", "waitReply", "Покупатель ждёт ответа", "Напомнить в Telegram, если вы долго не отвечаете"),
        ("CardinalPlus", "badReviewAlert", "Плохой отзыв", "Сразу сообщать об отзывах 1–3 ★ с кнопкой «Ответить»"),
        ("CardinalPlus", "watchdog", "Сторож", "Сообщить в Telegram, если Cardinal потерял связь с FunPay"),
        ("CardinalPlus", "quietHours", "Тихие часы", "Ночью уведомления без звука или утром одним сообщением"),
    ]),
    ("Отчёты", [
        ("CardinalPlus", "dailyReport", "Отчёт за день в Telegram", "Каждый вечер: заказы, выручка, баланс, склад"),
    ]),
    ("Ответы на отзывы", [
        ("ReviewReply", f"star{n}Reply", f"Отзыв {'★' * n}", "") for n in range(5, 0, -1)
    ]),
    ("Чёрный список", [
        ("BlockList", "blockDelivery", "Не выдавать товар", ""),
        ("BlockList", "blockResponse", "Не отвечать на команды", ""),
        ("BlockList", "blockNewMessageNotification", "Без уведомлений о сообщениях", ""),
        ("BlockList", "blockNewOrderNotification", "Без уведомлений о заказах", ""),
        ("BlockList", "blockCommandNotification", "Без уведомлений о командах", ""),
    ]),
]
ALLOWED_TOGGLES = {(s, o) for _, items in CORE_TOGGLES for s, o, *_ in items}

# Переменные, которые Cardinal подставляет в тексты (как в меню бота)
_V_COMMON = [("$date", "дата ДД.ММ.ГГГГ"), ("$date_text", "дата «1 января»"), ("$time", "время ЧЧ:ММ"),
             ("$username", "ник покупателя")]
_V_ORDER = [("$order_id", "номер заказа"), ("$order_link", "ссылка на заказ"), ("$order_title", "название заказа"),
            ("$game", "игра"), ("$category", "подкатегория")]
_V_MEDIA = [("$photo=", "фото: ID из /upload_chat_img"), ("$sleep=", "пауза в секундах")]

# Текстовые настройки, привязанные к переключателям: (секция, переключатель) -> поля
CORE_TEXTS = {
    ("Greetings", "sendGreetings"): [
        {"option": "greetingsText", "type": "textarea", "label": "Текст приветствия",
         "vars": _V_COMMON + [("$message_text", "сообщение покупателя"), ("$chat_name", "название чата")] + _V_MEDIA},
        {"option": "greetingsCooldown", "type": "number", "label": "Повторять не чаще, чем раз в N дней",
         "hint": "Одному и тому же покупателю приветствие придёт снова только через это время.", "min": 0},
    ],
    ("OrderConfirm", "sendReply"): [
        {"option": "replyText", "type": "textarea", "label": "Текст после подтверждения заказа",
         "vars": _V_COMMON + _V_ORDER + _V_MEDIA},
    ],
    ("CardinalPlus", "confirmReminder"): [
        {"option": "confirmReminderText", "type": "textarea", "label": "Текст напоминания",
         "hint": "Бот напишет его в чат покупателю, который оплатил, но ещё не подтвердил заказ. Максимум 2 раза на заказ.",
         "vars": _V_COMMON + _V_ORDER},
        {"option": "confirmReminderHours", "type": "number", "label": "Через сколько часов после оплаты напомнить", "min": 1},
        {"option": "confirmReminderRepeat", "type": "number", "label": "Напомнить ещё раз через N часов",
         "hint": "0 — напомнить только один раз. Заказы старше 3 дней бот не трогает.", "min": 0},
    ],
    ("CardinalPlus", "autoTicket"): [
        {"option": "autoTicketText", "type": "textarea", "label": "Текст обращения",
         "hint": "Обращение уходит от вашего имени в поддержку FunPay с темой «Покупатель забыл подтвердить заказ». "
                 "По каждому заказу — только один раз.",
         "vars": [("$orders", "номера заказов")]},
        {"option": "autoTicketHours", "type": "number", "label": "Через сколько часов после оплаты", "min": 24,
         "hint": "Не раньше чем через сутки — сначала покупателю приходит напоминание (если оно включено)."},
        {"option": "autoTicketMax", "type": "number", "label": "Сколько заказов в одном обращении, не больше", "min": 1},
        {"option": "autoTicketEvery", "type": "number", "label": "Проверять раз в N часов", "min": 1,
         "hint": "Одно обращение за проверку. О каждом отправленном тикете придёт сообщение в Telegram."},
        {"option": "ticketNow", "type": "button", "label": "Отправить тикет сейчас", "action": "ticket_now"},
    ],
    ("CardinalPlus", "dailyReport"): [
        {"option": "dailyReportTime", "type": "time", "label": "Во сколько присылать",
         "hint": "Отчёт придёт всем, кто вошёл в Telegram-бота Cardinal."},
        {"option": "reportNow", "type": "button", "label": "Прислать отчёт сейчас", "action": "report_now"},
    ],
    ("CardinalPlus", "waitReply"): [
        {"option": "waitReplyMinutes", "type": "number", "label": "Через сколько минут напомнить", "min": 1,
         "hint": "Ответом считается сообщение с сайта FunPay, из приложения или из Telegram-бота. "
                 "Автоприветствие, автовыдача и команды автоответчика — нет. Напоминание приходит один раз."},
    ],
    ("CardinalPlus", "watchdog"): [
        {"option": "watchdogMinutes", "type": "number", "label": "Сообщить, если связи нет дольше, минут", "min": 2,
         "hint": "Например, устарел golden_key, FunPay недоступен или пропал интернет. Когда связь вернётся, "
                 "придёт ещё одно сообщение. Если выключится сам компьютер, сообщить будет некому."},
    ],
    ("CardinalPlus", "quietHours"): [
        {"option": "quietFrom", "type": "time", "label": "С"},
        {"option": "quietTo", "type": "time", "label": "До"},
        {"option": "quietMode", "type": "select", "label": "Что делать с уведомлениями",
         "options": [["silent", "Присылать без звука"], ["hold", "Не присылать, а утром — одним сообщением"]],
         "hint": "Сообщения сторожа, о плохих отзывах и ответы на ваши команды приходят всегда, но без звука."},
    ],
    **{("ReviewReply", f"star{n}Reply"): [
        {"option": f"star{n}ReplyText", "type": "textarea", "label": f"Ответ на отзыв {'★' * n}",
         "hint": "Ответ публикуется под отзывом на FunPay.",
         "vars": _V_COMMON + _V_ORDER + [("$order_params", "параметры заказа")]},
    ] for n in range(1, 6)},
}
ALLOWED_TEXTS = {(s, f["option"]): f for (s, _), fields in CORE_TEXTS.items() for f in fields if f["type"] != "button"}


def read_cookie(headers, name: str) -> str:
    raw = headers.get("Cookie", "")
    if not raw:
        return ""
    try:
        c = SimpleCookie()
        c.load(raw)
        return c[name].value if name in c else ""
    except Exception:
        return ""


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


class TTLCache:
    def __init__(self):
        self._data: dict[str, tuple[float, Any]] = {}
        self._lock = threading.Lock()

    def get(self, key: str, ttl: float, producer: Callable[[], Any]) -> Any:
        with self._lock:
            hit = self._data.get(key)
            if hit and time.time() - hit[0] < ttl:
                return hit[1]
        value = producer()
        with self._lock:
            self._data[key] = (time.time(), value)
        return value

    def peek(self, key: str):
        with self._lock:
            hit = self._data.get(key)
            return hit[1] if hit else None

    def drop(self, key: str):
        with self._lock:
            self._data.pop(key, None)


class WebApp:
    def __init__(self, cardinal: Cardinal, host: str, port: int):
        self.cardinal = cardinal
        self.host = host
        self.port = port
        self.cache = TTLCache()
        self.public_url: str | None = None
        self.httpd: ThreadingHTTPServer | None = None
        # (метод, regex пути) -> обработчик(user, match, query, body)
        self.routes: list[tuple[str, re.Pattern, Callable]] = []
        self.lots = LotsService(cardinal)
        cardinal._webapp_lots = self.lots
        self.chats = ChatsService(cardinal)
        self.chats.install()
        self.stock = StockService(cardinal)
        self.stock.install()
        self.sales = SalesHistory(cardinal, self._order_to_dict)
        self.automation = AutomationService(cardinal, self.sales, self.stock)
        self.automation.start()
        self.audit = Audit(cardinal)
        # понятные названия настроек для журнала действий
        for _, items in CORE_TOGGLES:
            for s, o, label, _hint in items:
                self.audit.labels[(s, o)] = label
                for f in CORE_TEXTS.get((s, o), []):
                    self.audit.labels[(s, f["option"])] = f"{label}: {f['label'].lower()}"
        from webapp.guard import NOTIFICATION_TYPES
        self.audit.notification_names = {code: name for code, name, _ in NOTIFICATION_TYPES}
        self.guard = Guard(cardinal, self.automation, self.audit)
        self.guard.start()
        self.inbox = Inbox(cardinal, self.automation)
        self.inbox.install()
        self.inbox.start()
        self.chats.on_fetch = lambda chat_id, name, messages: self.inbox.archive(messages, chat_id, name)
        self.reviews = Reviews(cardinal, self.automation, self.sales)
        self.reviews.install()
        self.pulse = {"orders": 0, "lots": 0, "chats": 0, "reviews": 0, "stock": 0, "balance": 0, "raise": 0}
        self._pulse_lock = threading.Lock()
        self._balance_lock = threading.Lock()
        self._balance_refreshed_at = time.time() if cardinal.balance is not None else 0.0
        self._balance_refreshing = False
        self._afk_lock = threading.Lock()
        self._afk_path = os.path.join("storage", "cache", "afk_state.json")
        self._afk_replied: dict[int, float] = {}
        self._afk = self._load_afk()
        self._install_pulse()
        self.business = Business()
        self.schedule = Schedule(self.lots, self.audit)
        self.schedule.start()
        self._register_routes()

    # ---------- «что изменилось» — чтобы приложение обновлялось само ----------
    def bump(self, *keys: str) -> None:
        with self._pulse_lock:
            for k in keys:
                self.pulse[k] = self.pulse.get(k, 0) + 1

    @staticmethod
    def _balance_tuple(b) -> tuple | None:
        if b is None:
            return None
        return (b.total_rub, b.available_rub, b.total_usd, b.available_usd, b.total_eur, b.available_eur)

    def _schedule_balance_refresh(self, min_age: float = 60.0, delay: float = 0.0) -> None:
        """Фоновое обновление баланса FunPay без блокировки HTTP и без спама запросами."""
        crd = self.cardinal
        if not getattr(crd.account, "id", None):
            return
        now = time.time()
        with self._balance_lock:
            if self._balance_refreshing:
                return
            if self._balance_refreshed_at and (now - self._balance_refreshed_at) < min_age:
                return
            self._balance_refreshing = True

        def _worker():
            try:
                if delay > 0:
                    time.sleep(delay)
                old_sig = self._balance_tuple(crd.balance)
                new_bal = crd.get_balance()
                crd.balance = new_bal
                with self._balance_lock:
                    self._balance_refreshed_at = time.time()
                if self._balance_tuple(new_bal) != old_sig:
                    self.bump("balance")
            except Exception:
                with self._balance_lock:
                    self._balance_refreshed_at = time.time() - max(0.0, min_age - 30.0)
                logger.debug("TRACEBACK", exc_info=True)
            finally:
                with self._balance_lock:
                    self._balance_refreshing = False

        threading.Thread(target=_worker, daemon=True, name="webapp-balance").start()

    def _install_pulse(self) -> None:
        """События Cardinal → сбросить устаревшие данные и увеличить счётчики. Приложение раз в несколько секунд
        спрашивает только счётчики (без запросов к FunPay) и тихо перерисовывает открытый экран, если он устарел."""
        c = self.cardinal

        def safe(fn):
            def handler(*args):
                try:
                    fn(*args)
                except Exception:
                    logger.debug("TRACEBACK", exc_info=True)
            handler.plugin_uuid = None   # встроенный обработчик, работает всегда
            return handler

        def on_order(*_):
            self.cache.drop("orders")
            self.lots.mark_stale()          # количество и включённость лотов могли поменяться
            self.bump("orders", "lots")
            self._schedule_balance_refresh(min_age=15.0, delay=2.0)

        def on_status(*_):
            self.cache.drop("orders")
            self.bump("orders")
            self._schedule_balance_refresh(min_age=15.0, delay=2.0)

        def on_message(_c, event, *_):
            msg = getattr(event, "message", None)
            kind = str(getattr(getattr(msg, "type", None), "name", "") or "")
            self.bump("chats", *(["reviews", "orders"] if "FEEDBACK" in kind else []))
            if msg is not None and (not kind or kind == "NON_SYSTEM"):
                self._maybe_afk_reply(msg)

        def on_chat(*_):
            self.bump("chats")

        def on_delivery(*_):
            self.bump("stock", "orders")

        def on_raise(*_):
            self.bump("raise")

        for attr, fn in (("new_order_handlers", on_order), ("order_status_changed_handlers", on_status),
                         ("new_message_handlers", on_message), ("last_chat_message_changed_handlers", on_chat),
                         ("post_delivery_handlers", on_delivery), ("post_lots_raise_handlers", on_raise)):
            handlers = getattr(c, attr, None)
            if isinstance(handlers, list):
                handlers.append(safe(fn))

    # ---------- Режим «Отошёл / Отпуск» (AFK) ----------
    DEFAULT_AFK_TEXT = "Здравствуйте, $username! Сейчас я ненадолго отошёл от компьютера. Вернусь $return_time и сразу отвечу на ваш вопрос!"

    def _load_afk(self) -> dict:
        base = {"active": False, "until": 0, "message": self.DEFAULT_AFK_TEXT, "cooldown": 15, "sent": 0}
        try:
            if os.path.isfile(self._afk_path):
                with open(self._afk_path, "r", encoding="utf-8") as f:
                    raw = json.load(f)
                if isinstance(raw, dict):
                    base.update({k: raw[k] for k in base if k in raw})
        except Exception:
            pass
        return base

    def _save_afk(self) -> None:
        try:
            os.makedirs(os.path.dirname(self._afk_path), exist_ok=True)
            with open(self._afk_path, "w", encoding="utf-8") as f:
                json.dump(self._afk, f, ensure_ascii=False, indent=2)
        except Exception:
            logger.debug("AFK save error", exc_info=True)

    def _afk_status(self) -> dict:
        now = time.time()
        with self._afk_lock:
            if self._afk["active"] and self._afk["until"] and now >= self._afk["until"]:
                self._afk["active"] = False
                self._afk["until"] = 0
                self._save_afk()
            until = int(self._afk["until"] or 0)
            rem = max(0, int(until - now)) if (self._afk["active"] and until) else 0
            ret_label = f"в {datetime.datetime.fromtimestamp(until).strftime('%H:%M')}" if until else "в ближайшее время"
            return {
                "active": bool(self._afk["active"]),
                "until": until,
                "remaining_sec": rem,
                "return_label": ret_label,
                "message": str(self._afk.get("message") or self.DEFAULT_AFK_TEXT),
                "cooldown": int(self._afk.get("cooldown") or 15),
                "sent": int(self._afk.get("sent") or 0),
            }

    def _maybe_afk_reply(self, msg) -> None:
        st = self._afk_status()
        if not st["active"]:
            return
        crd = self.cardinal
        my_id = getattr(getattr(crd, "account", None), "id", None)
        author_id = getattr(msg, "author_id", None)
        chat_id = getattr(msg, "chat_id", None)
        if not chat_id or not author_id or author_id == my_id or author_id == 0:
            return
        now = time.time()
        cd_sec = max(60, st["cooldown"] * 60)
        with self._afk_lock:
            last = self._afk_replied.get(int(chat_id), 0.0)
            if now - last < cd_sec:
                return
            self._afk_replied[int(chat_id)] = now
        author = str(getattr(msg, "author", None) or getattr(msg, "chat_name", None) or "покупатель")
        text = st["message"].replace("$username", author).replace("$return_time", st["return_label"]).strip()
        if not text:
            return

        def _send():
            try:
                ok = bool(crd.send_message(chat_id, text, getattr(msg, "chat_name", None)))
                if ok:
                    with self._afk_lock:
                        self._afk["sent"] = int(self._afk.get("sent") or 0) + 1
                        self._save_afk()
                    logger.info(f"Mini App AFK: автоответ отправлен {author}")
            except Exception:
                logger.debug("AFK send error", exc_info=True)

        threading.Thread(target=_send, daemon=True, name="webapp-afk-reply").start()

    # ---------- инфраструктура ----------
    def route(self, method: str, pattern: str):
        def decorator(func):
            self.routes.append((method, re.compile(f"^{pattern}$"), func))
            return func
        return decorator

    def start(self):
        app = self

        class Handler(_Handler):
            webapp = app

        self.httpd = ThreadingHTTPServer((self.host, self.port), Handler)
        self.httpd.daemon_threads = True
        threading.Thread(target=self.httpd.serve_forever, daemon=True, name="webapp-http").start()
        logger.info(f"Mini App: веб-сервер запущен на http://{self.host}:{self.port}")

    def authorize(self, headers) -> dict:
        tg = self.cardinal.telegram
        if tg is None:
            raise ApiError("Telegram-бот выключен в настройках Cardinal.", 503)
        init_data = headers.get("X-Init-Data", "")
        if init_data:
            try:
                user = validate_init_data(init_data, self.cardinal.MAIN_CFG["Telegram"]["token"])
            except AuthError as e:
                raise ApiError(f"Нет доступа ({e}). Откройте приложение через бота.", 401)
            user["via"] = "telegram"
        else:
            # Браузер: cookie-сессия. Свой заголовок X-CP не даёт чужим сайтам слать запросы от имени пользователя.
            if headers.get("X-CP") != "1":
                raise ApiError("Нет доступа.", 401)
            user_id = sessions.get_session_user(read_cookie(headers, sessions.COOKIE_NAME))
            if user_id is None:
                raise ApiError("Сессия истекла. Отправьте боту /web, чтобы войти снова.", 401)
            user = {"id": user_id, "via": "browser"}
        if user["id"] not in tg.authorized_users:
            raise ApiError("Вы не авторизованы. Отправьте боту /start и введите пароль Cardinal.", 403)
        return user

    def login_link(self, user_id: int, host: str | None = None) -> str:
        base = self.public_url or (f"https://{host}" if host else f"http://{self.host}:{self.port}")
        return f"{base}/login?t={sessions.create_login_token(user_id)}"

    # ---------- данные ----------
    def _health(self) -> list[dict]:
        """Что сейчас мешает Cardinal нормально работать — показывается баннером на главной."""
        crd, out = self.cardinal, []
        try:
            if crd.old_mode_enabled:
                out.append({"id": "old_mode", "title": "Включён старый режим сообщений",
                            "text": "Плагины (например, Steam Guard Sender) не получают сообщения покупателей, "
                                    "а уведомления о сообщениях приходят только по непрочитанным чатам.",
                            "button": "Выключить"})
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
        tg = getattr(crd, "telegram", None)
        if tg is not None:
            try:
                chats = list((getattr(tg, "notification_settings", None) or {}).keys())
                chats += [str(u) for u in (getattr(tg, "authorized_users", None) or {})]
                off = [name for code, name in (("2", "сообщения"), ("4", "новые заказы"))
                       if not any(tg.is_notification_enabled(cid, code) for cid in set(chats))]
                if off:
                    out.append({"id": "notify_off", "title": "Уведомления в Telegram выключены: " + " и ".join(off),
                                "text": "Бот не присылает их ни в один чат. Включите нужные — это займёт минуту.",
                                "button": "Настроить"})
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
        return out

    @staticmethod
    def _money(value) -> float:
        try:
            return round(float(value), 2)
        except (TypeError, ValueError):
            return 0.0

    def _order_to_dict(self, o) -> dict:
        return {
            "id": o.id,
            "description": o.description,
            "price": o.price,
            "currency": str(o.currency),
            "amount": o.amount,
            "buyer": o.buyer_username,
            "buyer_id": o.buyer_id,
            "chat_id": o.chat_id,
            "status": o.status.name.lower(),
            "date": o.date.isoformat() if o.date else None,
            "subcategory": o.subcategory_name,
        }

    def _load_orders(self) -> list[dict]:
        def produce():
            _, orders, *_ = self.cardinal.account.get_sales()
            return [self._order_to_dict(o) for o in orders]
        return self.cache.get("orders", 30, produce)

    def _account_info(self) -> dict:
        acc = self.cardinal.account
        avatar = None
        profile = getattr(self.cardinal, "profile", None) or getattr(self.cardinal, "tg_profile", None)
        photo = getattr(profile, "profile_photo", None) if profile else None
        # У FunPay без загруженного фото стоит стандартная заглушка — её не показываем, остаётся буква
        if photo and photo.startswith("https://") and "/img/layout/avatar" not in photo:
            avatar = photo
        return {"id": getattr(acc, "id", None), "username": getattr(acc, "username", None), "avatar": avatar,
                "profile_link": f"https://funpay.com/users/{acc.id}/" if getattr(acc, "id", None) else None}

    def _plugin_entry(self, uuid: str, p) -> dict:
        spec = plugin_api.get_webapp_spec(p.plugin) or {}
        return {
            "uuid": uuid,
            "name": p.name,
            "version": p.version,
            "description": p.description,
            "credits": p.credits,
            "enabled": p.enabled,
            "pinned": p.pinned,
            "icon": spec.get("icon") or "🧩",
            "has_ui": bool(spec.get("settings") or plugin_api.has_page(spec)),
            "has_page": plugin_api.has_page(spec),
            "has_tg_settings": bool(p.settings_page),
            "commands": dict(p.commands),
            "warnings": self._plugin_warnings(uuid),
            "pending_update": self._pending_update(uuid),
            "license": self._plugin_license(p),
        }

    def _plugin_license(self, p):
        """Лицензия плагина из магазина (блок Sqeye Shop): {"ok", "text", "shop"} или None, если её нет."""
        check = getattr(p.plugin, "sqeye_license", None)
        if not callable(check):
            return None
        try:
            ok, text = check(self.cardinal)
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
            ok, text = False, "не удалось проверить лицензию"
        return {"ok": bool(ok), "text": str(text), "shop": str(getattr(p.plugin, "SQEYE_SHOP", "") or ""),
                "dev": not getattr(p.plugin, "SQEYE_LICENSE", "")}

    @staticmethod
    def _pending_update(uuid: str):
        from webapp import plugin_installer
        return plugin_installer.PENDING.get(uuid)

    @staticmethod
    def _plugin_warnings(uuid: str) -> list:
        """Замечания по плагину: одинаковые команды с другими плагинами, ошибки в хэндлерах бота."""
        try:
            from Utils import command_guard
            return command_guard.plugin_warnings(uuid)
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)
            return []

    def _get_plugin(self, uuid: str):
        p = self.cardinal.plugins.get(uuid)
        if p is None:
            raise ApiError("Плагин не найден.", 404)
        return p

    # ---------- маршруты ----------
    def _register_routes(self):
        crd = self.cardinal

        @self.route("POST", "/api/login-link")
        def login_link(user, m, q, body):
            return {"url": self.login_link(user["id"], q.get("_host"))}

        @self.route("GET", "/api/me")
        def me(user, m, q, body):
            acc = crd.account
            return {
                "user": {"id": user["id"], "first_name": user.get("first_name"), "username": user.get("username"),
                         "via": user.get("via")},
                "account": self._account_info(),
                "version": crd.VERSION,
                "plus_version": plus_version.VERSION,
                "keep_alive": bool(__import__("webapp")._state.get("front")),
                "uptime": int(time.time()) - crd.start_time,
                "afk": self._afk_status(),
            }

        @self.route("GET", "/api/plus/update")
        def plus_update_status(user, m, q, body):
            """Обновление Cardinal Plus: текущая и последняя версия (с ?check=1 — спросить GitHub прямо сейчас)."""
            return plus_updater.check(force=True) if q.get("check") else plus_updater.status()

        @self.route("POST", "/api/plus/update")
        def plus_update_install(user, m, q, body):
            st = plus_updater.status()
            if not st["available"]:
                raise ApiError(st["error"] or f"У вас последняя версия Cardinal Plus {plus_version.VERSION}.")
            try:
                plus_updater.install_async()
            except plus_updater.UpdateError as e:
                raise ApiError(str(e))
            logger.info(f"Mini App: {user['id']} обновляет Cardinal Plus {plus_version.VERSION} → {st['latest']['version']}")
            return plus_updater.status()

        @self.route("GET", "/api/pulse")
        def pulse(user, m, q, body):
            # Пока приложение открыто, баланс обновляется в фоне не чаще раза в минуту.
            self._schedule_balance_refresh(min_age=60.0)
            with self._pulse_lock:
                return {"v": dict(self.pulse)}

        @self.route("GET", "/api/dashboard")
        def dashboard(user, m, q, body):
            b = crd.balance
            balance = None
            if b is not None:
                balance = {
                    "rub": self._money(b.total_rub), "rub_available": self._money(b.available_rub),
                    "usd": self._money(b.total_usd), "usd_available": self._money(b.available_usd),
                    "eur": self._money(b.total_eur), "eur_available": self._money(b.available_eur),
                }
            lots_total = lots_active = None
            try:
                fresh = getattr(self.lots, "_cache", None)   # список с вкладки «Лоты» свежее профиля с запуска Cardinal
                if fresh and not fresh[1].get("demo"):
                    lots_total = sum(g["total"] for g in fresh[1]["games"])
                    lots_active = sum(g["active"] for g in fresh[1]["games"])
                else:
                    if crd.profile is not None:
                        lots_total = len(crd.profile.get_lots())
                    if crd.curr_profile is not None:
                        lots_active = len(crd.curr_profile.get_lots())
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)

            today = {"count": 0, "sum": {}}
            paid_now = 0
            orders_error = None
            today_date = datetime.date.today()
            week = [{"date": (today_date - datetime.timedelta(days=i)).isoformat(), "count": 0, "sum": {}}
                    for i in range(6, -1, -1)]
            week_index = {d["date"]: d for d in week}
            recent = []
            today_orders = []
            try:
                all_orders = self._load_orders()
                bl = set(crd.blacklist)
                recent = [{**o, "blacklisted": o["buyer"] in bl} for o in all_orders[:5]]
                for o in all_orders:
                    if o["status"] == "paid":
                        paid_now += 1
                    if not o["date"] or o["status"] in ("refunded", "partially_refunded"):
                        continue
                    day = datetime.datetime.fromisoformat(o["date"]).date()
                    bucket = week_index.get(day.isoformat())
                    if bucket is not None:
                        bucket["count"] += 1
                        bucket["sum"][o["currency"]] = round(bucket["sum"].get(o["currency"], 0) + o["price"], 2)
                    if day == today_date:
                        today["count"] += 1
                        today["sum"][o["currency"]] = round(today["sum"].get(o["currency"], 0) + o["price"], 2)
                        today_orders.append(o)
            except Exception as e:
                orders_error = str(e) or e.__class__.__name__
                logger.debug("TRACEBACK", exc_info=True)
            if self.business.has_costs():
                today["profit"] = self.business.profit(today_orders)

            upd = plus_updater.status()
            return {
                "plus_update": {"available": upd["available"], "version": (upd["latest"] or {}).get("version")},
                "balance": balance,
                "lots": {"total": lots_total, "active": lots_active},
                "orders": {"today": today, "paid": paid_now, "error": orders_error, "week": week, "recent": recent},
                "modules": {
                    "autoRaise": crd.autoraise_enabled,
                    "autoResponse": crd.autoresponse_enabled,
                    "autoDelivery": crd.autodelivery_enabled,
                },
                "plugins": {"total": len(crd.plugins), "enabled": sum(1 for p in crd.plugins.values() if p.enabled)},
                "stock": self.stock.alerts(),
                "uptime": int(time.time()) - crd.start_time,
                "account": self._account_info(),
                "guard": self.guard.status(),
                "waiting": len(self.inbox.waiting_info()),
                "plan": self.business.plan,
                "reviews": {k: v for k, v in self.reviews.list().items() if k in ("avg", "total", "bad", "no_reply")},
                "health": self._health(),
            }

        @self.route("POST", "/api/health/fix")
        def health_fix(user, m, q, body):
            if body.get("id") != "old_mode":
                raise ApiError("Неизвестное действие.")
            if crd.old_mode_enabled:
                crd.switch_msg_get_mode()
                logger.info(f"Mini App: {user.get('username')} ({user['id']}) выключил старый режим сообщений")
            return {"ok": True, "health": self._health()}

        @self.route("POST", "/api/balance/refresh")
        def refresh_balance(user, m, q, body):
            try:
                crd.balance = crd.get_balance()
                with self._balance_lock:
                    self._balance_refreshed_at = time.time()
                self.bump("balance")
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError("Не удалось обновить баланс, попробуйте позже.", 424)
            return dashboard(user, m, q, body)

        def buyer_trust(name: str, buyer_orders: list, rev: dict | None, blacklisted: bool) -> dict:
            """Оценка надёжности покупателя по истории заказов, отзывам и чёрному списку."""
            closed = sum(1 for o in buyer_orders if o.get("status") == "closed")
            paid = sum(1 for o in buyer_orders if o.get("status") == "paid")
            refunds = sum(1 for o in buyer_orders if o.get("status") in ("refunded", "partially_refunded"))
            total = len(buyer_orders)
            rev_count = int((rev or {}).get("count") or 0)
            bad_rev = int((rev or {}).get("bad") or 0)
            avg_stars = round(float(rev["avg"]), 1) if rev and rev.get("avg") else None

            reasons: list[str] = []
            if blacklisted:
                reasons.append("В чёрном списке")
            if closed:
                reasons.append(f"Успешных заказов: {closed}")
            elif paid:
                reasons.append(f"В работе: {paid}")
            else:
                reasons.append("Нет закрытых заказов")
            if refunds:
                reasons.append(f"Возвратов: {refunds}")
            if bad_rev:
                reasons.append(f"Плохих отзывов: {bad_rev}")
            elif rev_count and avg_stars is not None:
                reasons.append(f"Отзывы: ★ {avg_stars} ({rev_count})")

            if blacklisted:
                level, label, score = "danger", "В чёрном списке", 1
            elif refunds >= 2 or (refunds >= 1 and closed == 0) or bad_rev >= 2:
                level, label, score = "danger", "Высокий риск", 1
            elif refunds == 1 or bad_rev == 1:
                level, label, score = "warn", "Есть нюансы", 2
            elif closed >= 5:
                level, label, score = "vip", "Надёжный · VIP", 4
            elif closed >= 2:
                level, label, score = "good", "Проверенный", 4
            elif closed == 1:
                level, label, score = "ok", "1 успешный заказ", 3
            else:
                level, label, score = "new", "Новый покупатель", 2

            return {
                "level": level, "label": label, "score": score,
                "closed": closed, "paid": paid, "refunds": refunds, "total": total,
                "bad_reviews": bad_rev, "avg_stars": avg_stars, "reviews_count": rev_count,
                "blacklisted": blacklisted, "reasons": reasons,
            }

        @self.route("GET", "/api/orders")
        def orders(user, m, q, body):
            if q.get("refresh"):
                self.cache.drop("orders")
            try:
                all_items = self._load_orders()
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError("Не удалось загрузить заказы с FunPay.", 424)
            counts = {"": len(all_items)}
            by_buyer: dict[str, list] = {}
            for o in all_items:
                counts[o["status"]] = counts.get(o["status"], 0) + 1
                by_buyer.setdefault(o["buyer"], []).append(o)
            status = q.get("status")
            items = [o for o in all_items if o["status"] == status] if status else all_items
            bl = set(crd.blacklist)
            revs = self.reviews.by_buyer()
            trust_cache: dict[str, dict] = {}
            out = []
            for o in items:
                bn = o["buyer"]
                if bn not in trust_cache:
                    trust_cache[bn] = buyer_trust(bn, by_buyer.get(bn, []), revs.get(bn), bn in bl)
                out.append({**o, "blacklisted": bn in bl, "trust": trust_cache[bn]})
            return {"orders": out, "counts": counts}

        # ---------- склад автовыдачи ----------
        def stock_call(fn, *args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except StockError as e:
                raise ApiError(str(e))

        @self.route("GET", "/api/stock")
        def stock_overview(user, m, q, body):
            return stock_call(self.stock.overview)

        @self.route("GET", "/api/stock/file")
        def stock_file(user, m, q, body):
            return stock_call(self.stock.items, q.get("name") or "", q.get("q") or "")

        @self.route("POST", "/api/stock/file")
        def stock_file_change(user, m, q, body):
            s, action, name = self.stock, str(body.get("action") or ""), str(body.get("name") or "")
            if action == "create":
                return stock_call(s.create, name)
            if action == "add":
                return stock_call(s.add, name, str(body.get("text") or ""), body.get("dedupe", True) is not False)
            if action == "remove":
                index = body.get("index")
                index = int(index) if isinstance(index, (int, float)) and not isinstance(index, bool) else -1
                return stock_call(s.remove, name, index, str(body.get("text") or ""))
            if action == "clear":
                return stock_call(s.clear, name)
            if action == "delete":
                return stock_call(s.delete, name)
            if action == "low":
                return stock_call(s.set_low, name, body.get("value"))
            raise ApiError("Неизвестное действие.")

        @self.route("POST", "/api/stock/lot")
        def stock_lot_change(user, m, q, body):
            s, action, title = self.stock, str(body.get("action") or ""), str(body.get("title") or "")
            if action == "link":
                return stock_call(s.link, title, body.get("file") or None, body.get("new_file") or None,
                                  body.get("response") or None)
            if action == "update":
                return stock_call(s.update, title, {k: body[k] for k in ("file", "response", "disabled", "multi_off") if k in body})
            if action == "unlink":
                return stock_call(s.unlink, title)
            raise ApiError("Неизвестное действие.")

        # ---------- чаты ----------
        def chats_call(fn, *args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except ChatError as e:
                raise ApiError(str(e))

        @self.route("GET", "/api/chats")
        def chats_list(user, m, q, body):
            result = chats_call(self.chats.list)
            waiting = self.inbox.waiting_info()
            cached_orders = self.cache.peek("orders") or []
            buyers_all = {str(o.get("buyer") or "").lower() for o in cached_orders}
            buyers_paid = {str(o.get("buyer") or "").lower() for o in cached_orders if o.get("status") == "paid"}
            for c in result["chats"]:
                c["waiting"] = waiting.get(c["id"])
                nm = str(c.get("name") or "").lower()
                c["has_order"] = nm in buyers_all
                c["paid_order"] = nm in buyers_paid
            result["waiting"] = sum(1 for c in result["chats"] if c["waiting"] is not None)
            return result

        @self.route("GET", "/api/chats/search")
        def chats_search(user, m, q, body):
            try:
                orders = self._load_orders()
            except Exception:
                orders = []
            try:
                return self.inbox.search(q.get("q") or "", orders)
            except ValueError as e:
                raise ApiError(str(e))

        @self.route("GET", "/api/chats/archive")
        def chats_archive(user, m, q, body):
            return self.inbox.archive_stats()

        @self.route("POST", "/api/chats/index")
        def chats_index(user, m, q, body):
            return {"job": self.inbox.start_index(body.get("count") or 30)}

        @self.route("GET", "/api/chats/templates")
        def chat_templates(user, m, q, body):
            return {"templates": self.chats.templates()}

        @self.route("POST", "/api/chats/templates")
        def chat_templates_change(user, m, q, body):
            index = body.get("index")
            index = int(index) if isinstance(index, (int, float)) and not isinstance(index, bool) else None
            items = chats_call(self.chats.change_templates, str(body.get("action") or ""), body.get("text"), index)
            return {"templates": items}

        @self.route("GET", r"/api/chats/(?P<chat_id>\d{1,15})")
        def chat_history(user, m, q, body):
            since = q.get("since") or "0"
            since = int(since) if since.isdigit() else 0
            return chats_call(self.chats.history, int(m["chat_id"]), since, q.get("read") == "1")

        @self.route("POST", r"/api/chats/(?P<chat_id>\d{1,15})/send")
        def chat_send(user, m, q, body):
            result = chats_call(self.chats.send, int(m["chat_id"]), str(body.get("text") or ""))
            logger.info(f"Mini App: {user['id']} ответил в чат {m['chat_id']}")
            return result

        @self.route("POST", r"/api/chats/(?P<chat_id>\d{1,15})/image")
        def chat_image(user, m, q, body):
            raw = str(body.get("image") or "")
            if "," in raw[:100]:
                raw = raw.split(",", 1)[1]  # «data:image/jpeg;base64,....»
            try:
                data = base64.b64decode(raw, validate=True)
            except (ValueError, TypeError):
                raise ApiError("Картинка повреждена — попробуйте выбрать её ещё раз.")
            result = chats_call(self.chats.send_image, int(m["chat_id"]), data)
            logger.info(f"Mini App: {user['id']} отправил картинку в чат {m['chat_id']}")
            return result

        @self.route("GET", r"/api/chats/(?P<chat_id>\d{1,15})/buyer")
        def chat_buyer(user, m, q, body):
            info = self.chats.info(int(m["chat_id"]))
            name = info["name"]
            is_bl = bool(name and name in crd.blacklist)
            rev = self.reviews.by_buyer().get(name) if name else None
            result = {"name": name, "blacklisted": is_bl,
                      "profile": f"https://funpay.com/users/{info['interlocutor_id']}/" if info["interlocutor_id"] else None,
                      "orders": None, "count": 0, "sum": {}, "reviews": rev,
                      "trust": buyer_trust(name or "", [], rev, is_bl) if name else None}
            if not name:
                return result
            try:
                orders = [o for o in self._load_orders() if o["buyer"] == name]
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                return result
            total: dict[str, float] = {}
            for o in orders:
                if o["status"] not in ("refunded", "partially_refunded"):
                    total[o["currency"]] = round(total.get(o["currency"], 0) + self._money(o["price"]), 2)
            result.update(orders=orders[:15], count=len(orders), sum=total,
                          trust=buyer_trust(name, orders, rev, is_bl))
            return result

        # ---------- лоты ----------
        def lots_call(fn, *args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except LotsError as e:
                raise ApiError(str(e))
            except ApiError:
                raise
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError("Не удалось связаться с FunPay, попробуйте позже.", 424)

        @self.route("GET", "/api/lots")
        def lots_list(user, m, q, body):
            return lots_call(self.lots.list, refresh=bool(q.get("refresh")))

        @self.route("GET", r"/api/lots/(?P<lot_id>\d+)")
        def lot_details(user, m, q, body):
            return lots_call(self.lots.details, int(m["lot_id"]))

        @self.route("POST", r"/api/lots/(?P<lot_id>\d+)")
        def lot_update(user, m, q, body):
            price = body.get("price")
            if price is not None:
                try:
                    price = float(str(price).replace(",", "."))
                except ValueError:
                    raise ApiError("Некорректная цена.")
            active = body.get("active")
            active = None if active is None else bool(active)
            result = lots_call(self.lots.update_one, int(m["lot_id"]), price=price, active=active)
            logger.info(f"Mini App: {user['id']} изменил лот {m['lot_id']}: цена {result['price']}, активен {result['active']}")
            return result

        @self.route("POST", r"/api/lots/(?P<lot_id>\d+)/delete")
        def lot_delete(user, m, q, body):
            result = lots_call(self.lots.delete_one, int(m["lot_id"]))
            logger.info(f"Mini App: {user['id']} удалил лот {m['lot_id']}")
            return result

        @self.route("POST", "/api/lots/bulk")
        def lots_bulk(user, m, q, body):
            ids = body.get("ids") or []
            if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
                raise ApiError("Некорректный список лотов.")
            job_id = lots_call(self.lots.start_bulk, list(dict.fromkeys(ids)), body.get("op") or {}, user["id"])
            return {"job": job_id}

        @self.route("GET", r"/api/lots/jobs/(?P<job>[0-9a-f]{16})")
        def lots_job(user, m, q, body):
            job = self.lots.jobs.get(m["job"])
            if not job:
                raise ApiError("Задача не найдена.", 404)
            return job

        @self.route("POST", "/api/lots/demo")
        def lots_demo(user, m, q, body):
            lots_call(self.lots.set_demo, bool(body.get("enabled")))
            logger.info(f"Mini App: {user['id']} {'включил' if self.lots.demo else 'выключил'} демо-режим лотов.")
            return {"ok": True, "demo": self.lots.demo}

        @self.route("POST", "/api/lots/subcategory")
        def lots_add_sub(user, m, q, body):
            try:
                sub_id = int(body.get("id"))
            except (TypeError, ValueError):
                raise ApiError("Укажите номер подкатегории.")
            lots_call(self.lots.add_subcategory, sub_id)
            return {"ok": True}

        @self.route("POST", "/api/lots/calc")
        def lots_calc(user, m, q, body):
            raw_price = body.get("price")
            try:
                price = float(str(raw_price).replace(",", "."))
            except (TypeError, ValueError):
                raise ApiError("Некорректная цена.")
            mode = str(body.get("mode") or "seller")
            if mode not in ("seller", "buyer"):
                raise ApiError("Некорректный режим расчёта.")
            raw_sub = body.get("subcategory_id")
            raw_lot = body.get("lot_id")
            try:
                sub_id = int(raw_sub) if raw_sub not in (None, "", 0) else None
            except (TypeError, ValueError):
                raise ApiError("Некорректный номер раздела.")
            try:
                lot_id = int(raw_lot) if raw_lot not in (None, "", 0) else None
            except (TypeError, ValueError):
                raise ApiError("Некорректный номер лота.")
            return lots_call(self.lots.calc_price, subcategory_id=sub_id, lot_id=lot_id, price=price, mode=mode)

        @self.route("GET", r"/api/lots/(?P<lot_id>\d+)/copy")
        def lot_copy_info(user, m, q, body):
            return lots_call(self.lots.copy_info, int(m["lot_id"]))

        @self.route("POST", r"/api/lots/(?P<lot_id>\d+)/copy")
        def lot_copy(user, m, q, body):
            price = body.get("price")
            if price not in (None, ""):
                try:
                    price = float(str(price).replace(",", "."))
                except ValueError:
                    raise ApiError("Некорректная цена.")
            else:
                price = None
            title = body.get("title")
            result = lots_call(self.lots.copy, int(m["lot_id"]), None if title is None else str(title), price,
                               bool(body.get("active")))
            logger.info(f"Mini App: {user['id']} скопировал лот {m['lot_id']}")
            return result

        @self.route("GET", "/api/lots/schedule")
        def lots_schedule(user, m, q, body):
            return self.schedule.state()

        @self.route("POST", "/api/lots/schedule")
        def lots_schedule_change(user, m, q, body):
            action = body.get("action")
            try:
                if action == "save":
                    return self.schedule.save_rule(body.get("rule") or {})
                if action == "toggle":
                    return self.schedule.toggle(str(body.get("id") or ""), bool(body.get("enabled")))
                if action == "delete":
                    return self.schedule.delete(str(body.get("id") or ""))
            except ValueError as e:
                raise ApiError(str(e))
            raise ApiError("Неизвестное действие.")

        @self.route("GET", "/api/blacklist")
        def blacklist(user, m, q, body):
            return {"users": sorted(crd.blacklist, key=lambda x: x.lower())}

        @self.route("POST", "/api/blacklist/(?P<action>add|remove)")
        def blacklist_change(user, m, q, body):
            from Utils import cardinal_tools
            nickname = str(body.get("nickname") or "").strip()
            if not nickname or len(nickname) > 64 or any(ch.isspace() for ch in nickname):
                raise ApiError("Укажите ник покупателя на FunPay — одним словом, без пробелов.")
            if m["action"] == "add":
                if nickname in crd.blacklist:
                    raise ApiError(f"{nickname} уже в чёрном списке.", 409)
                crd.blacklist.append(nickname)
            else:
                if nickname not in crd.blacklist:
                    raise ApiError(f"{nickname} нет в чёрном списке.", 404)
                crd.blacklist.remove(nickname)
            cardinal_tools.cache_blacklist(crd.blacklist)
            logger.info(f"Mini App: {user['id']} {'добавил в ЧС' if m['action'] == 'add' else 'убрал из ЧС'} {nickname}")
            return {"ok": True, "users": sorted(crd.blacklist, key=lambda x: x.lower())}

        @self.route("GET", "/api/settings")
        def get_settings(user, m, q, body):
            groups = []
            auto = self.automation
            plus = lambda s: s == "CardinalPlus"  # настройки Cardinal+ хранятся отдельно от _main.cfg
            for title, items in CORE_TOGGLES:
                groups.append({"title": title, "items": [
                    {"section": s, "option": o, "label": label, "hint": hint,
                     "value": auto.flag(o) if plus(s) else crd.MAIN_CFG[s].getboolean(o),
                     "fields": [
                         {**{k: v for k, v in f.items() if k != "vars"},
                          "vars": [list(x) for x in f.get("vars", [])],
                          "value": (auto.get(f["option"]) if f["type"] != "button" else None) if plus(s)
                          else crd.MAIN_CFG[s].get(f["option"], "")}
                         for f in CORE_TEXTS.get((s, o), []) if plus(s) or crd.MAIN_CFG.has_option(s, f["option"])
                     ]}
                    for s, o, label, hint in items if plus(s) or crd.MAIN_CFG.has_option(s, o)
                ]})
            return {"groups": groups}

        @self.route("POST", "/api/settings/text")
        def set_text(user, m, q, body):
            section, option = body.get("section"), body.get("option")
            field = ALLOWED_TEXTS.get((section, option))
            if field is not None and section == "CardinalPlus":
                try:
                    value = self.automation.set_text(option, body.get("value"))
                except ValueError as e:
                    raise ApiError(str(e))
                logger.info(f"Mini App: {user['id']} изменил {option}")
                return {"ok": True, "value": value}
            if field is None or not crd.MAIN_CFG.has_option(section, option):
                raise ApiError("Эту настройку нельзя менять из приложения.")
            value = body.get("value")
            if field["type"] == "number":
                try:
                    num = float(str(value).replace(",", "."))
                except (TypeError, ValueError):
                    raise ApiError("Нужно число.")
                if num < field.get("min", 0):
                    raise ApiError(f"Минимум {field.get('min', 0)}.")
                value = str(int(num) if num.is_integer() else num)
            else:
                value = "" if value is None else str(value).replace("\r\n", "\n")
                if len(value) > 4000:
                    raise ApiError("Слишком длинный текст (максимум 4000 символов).")
                if not value.strip() and section != "ReviewReply":
                    raise ApiError("Текст не может быть пустым.")
            crd.MAIN_CFG[section][option] = value
            crd.save_config(crd.MAIN_CFG, "configs/_main.cfg")
            logger.info(f"Mini App: {user['id']} изменил {section}.{option}")
            return {"ok": True, "value": value}

        @self.route("POST", "/api/settings")
        def set_setting(user, m, q, body):
            section, option, value = body.get("section"), body.get("option"), bool(body.get("value"))
            if (section, option) not in ALLOWED_TOGGLES:
                raise ApiError("Эту настройку нельзя менять из приложения.")
            if section == "CardinalPlus":
                value = self.automation.set_flag(option, value)
                logger.info(f"Mini App: {user['id']} {'включил' if value else 'выключил'} {option}")
                return {"ok": True, "value": value}
            current = crd.MAIN_CFG[section].getboolean(option)
            if current != value:
                if (section, option) == ("FunPay", "oldMsgGetMode"):
                    crd.switch_msg_get_mode()
                else:
                    crd.MAIN_CFG[section][option] = "1" if value else "0"
                    crd.save_config(crd.MAIN_CFG, "configs/_main.cfg")
                logger.info(f"Mini App: {user.get('username')} ({user['id']}) изменил {section}.{option} -> {int(value)}")
            return {"ok": True, "value": crd.MAIN_CFG[section].getboolean(option)}

        @self.route("POST", "/api/automation/action")
        def automation_action(user, m, q, body):
            if body.get("action") == "ticket_now":
                try:
                    r = self.automation.check_tickets(manual=True)
                except ValueError as e:
                    raise ApiError(str(e))
                except Exception:
                    logger.debug("TRACEBACK", exc_info=True)
                    raise ApiError("Не удалось отправить тикет — попробуйте через минуту.")
                return {"ok": True, "sent": len(r.get("sent") or []), "message": r.get("message"), "url": r.get("url")}
            if body.get("action") != "report_now":
                raise ApiError("Неизвестное действие.")
            try:
                sent = self.automation.send_report(mark=False)
            except ValueError as e:
                raise ApiError(str(e))
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError("Не удалось собрать отчёт — FunPay не ответил. Попробуйте через минуту.")
            return {"ok": True, "sent": sent}

        @self.route("GET", "/api/stats")
        def stats(user, m, q, body):
            days = q.get("days") or "30"
            days = int(days) if days.isdigit() and int(days) in (7, 30, 90, 365) else 30
            r = self.sales.request(days, refresh=q.get("refresh") == "1")
            if not r["ready"]:
                if r.get("error"):
                    raise ApiError(r["error"])
                return {"ready": False, "pages": r.get("pages", 0)}
            orders = r["orders"]
            bl = set(crd.blacklist)
            summary = summarize(orders, days)
            main = summary.get("currency") or "₽"
            lot_profit = self.business.lot_profits(orders, main)
            for lot in summary["top_lots"]:
                p = lot_profit.get(lot["title"]) or {}
                lot["profit"] = p.get("profit")
                lot["unit_cost"] = p.get("unit_cost")
            # себестоимость можно задать для любого товара за период, не только из топа
            titles = sorted({o.get("description") or "—" for o in orders if o.get("status") not in ("refunded", "partially_refunded")})
            prev_summary = None
            try:
                cur_since = datetime.datetime.combine(datetime.date.today() - datetime.timedelta(days=days - 1), datetime.time())
                prev_since = cur_since - datetime.timedelta(days=days)
                if self.sales._fresh_for(prev_since):
                    prev_orders = [o for o in self.sales._orders_since(prev_since)
                                   if o.get("date") and datetime.datetime.fromisoformat(o["date"]) < cur_since]
                    ps = summarize(prev_orders, days)
                    prev_summary = {"revenue": ps.get("revenue") or {}, "orders": ps.get("orders", 0),
                                    "avg": ps.get("avg", 0), "refunds": ps.get("refunds", 0), "currency": ps.get("currency") or main}
            except Exception:
                prev_summary = None
            return {"ready": True, "summary": summary, "prev": prev_summary, "partial": r["partial"],
                    "covered_from": r["covered_from"], "orders": [{**o, "blacklisted": o["buyer"] in bl} for o in orders],
                    "profit": self.business.profit(orders, main) if self.business.has_costs() else None,
                    "costs": self.business.settings(), "titles": titles[:500]}

        # ---------- отзывы ----------
        @self.route("GET", "/api/reviews")
        def reviews_list(user, m, q, body):
            return self.reviews.list(q.get("filter") or "", q.get("q") or "")

        @self.route("POST", "/api/reviews/reply")
        def reviews_reply(user, m, q, body):
            try:
                if body.get("delete"):
                    item = self.reviews.delete_reply(str(body.get("order_id") or ""))
                else:
                    item = self.reviews.reply(str(body.get("order_id") or ""), str(body.get("text") or ""))
            except ReviewError as e:
                raise ApiError(str(e))
            return {"item": item}

        @self.route("POST", "/api/reviews/fetch")
        def reviews_fetch(user, m, q, body):
            try:
                orders = self._load_orders()
            except Exception:
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError("Не удалось загрузить заказы с FunPay.", 424)
            return {"job": self.reviews.start_fetch(orders, body.get("limit") or 40)}

        # ---------- покупатели, план, себестоимость ----------
        @self.route("GET", "/api/buyers")
        def buyers(user, m, q, body):
            r = self.sales.request(365, refresh=q.get("refresh") == "1")
            if not r["ready"]:
                if r.get("error"):
                    raise ApiError(r["error"])
                return {"ready": False, "pages": r.get("pages", 0)}
            return {"ready": True, "partial": r["partial"], "covered_from": r["covered_from"],
                    "buyers": self.business.buyers(r["orders"], self.reviews.by_buyer(), crd.blacklist)}

        @self.route("GET", "/api/plan")
        def plan(user, m, q, body):
            r = self.sales.request(max(1, datetime.date.today().day))
            if not r["ready"]:
                if r.get("error"):
                    raise ApiError(r["error"])
                return {"ready": False, "pages": r.get("pages", 0)}
            return {"ready": True, **self.business.plan_status(r["orders"])}

        @self.route("POST", "/api/plan")
        def plan_set(user, m, q, body):
            try:
                return self.business.set_plan(body.get("amount"))
            except ValueError as e:
                raise ApiError(str(e))

        @self.route("GET", "/api/costs")
        def costs(user, m, q, body):
            return self.business.settings()

        @self.route("POST", "/api/costs")
        def costs_set(user, m, q, body):
            try:
                if "default_pct" in body:
                    return self.business.set_default_pct(body.get("default_pct"))
                return self.business.set_cost(str(body.get("title") or ""), body.get("cost"))
            except ValueError as e:
                raise ApiError(str(e))

        # ---------- уведомления и сторож ----------
        @self.route("GET", "/api/notifications")
        def notifications(user, m, q, body):
            return {**self.guard.notification_chats(user["id"]), "guard": self.guard.status()}

        @self.route("POST", "/api/notifications")
        def notifications_set(user, m, q, body):
            try:
                value = self.guard.set_notification(str(body.get("chat") or ""), str(body.get("type") or ""),
                                                    bool(body.get("value")))
            except ValueError as e:
                raise ApiError(str(e))
            return {"ok": True, "value": value}

        @self.route("GET", "/api/guard")
        def guard_status(user, m, q, body):
            return self.guard.status()

        # ---------- резервная копия и журнал ----------
        def backup_blob(body) -> bytes:
            raw = str(body.get("content") or "")
            if "," in raw[:100]:
                raw = raw.split(",", 1)[1]
            try:
                return base64.b64decode(raw, validate=True)
            except (ValueError, TypeError):
                raise ApiError("Файл повреждён — выберите его ещё раз.")

        @self.route("POST", "/api/backup/make")
        def backup_make(user, m, q, body):
            try:
                blob, info = backup_mod.make(str(body.get("password") or ""))
            except backup_mod.BackupError as e:
                raise ApiError(str(e))
            name = f"cardinal-plus-{datetime.date.today().isoformat()}.cpbak"
            logger.info(f"Mini App: {user['id']} создал резервную копию ({info['files']} файлов)")
            if body.get("send"):
                tg = crd.telegram
                import io as _io
                doc = _io.BytesIO(blob)
                doc.name = name
                try:
                    tg.bot.send_document(user["id"], doc, caption=f"🗄 Резервная копия Cardinal+: {info['files']} файлов. "
                                                                  f"Зашифрована вашим паролем. Не пересылайте её.")
                except Exception:
                    logger.debug("TRACEBACK", exc_info=True)
                    raise ApiError("Не удалось отправить файл в Telegram. Если копия больше 50 МБ — скачайте её.")
                return {"sent": True, **info}
            if len(blob) > 60 * 1024 * 1024:
                raise ApiError("Копия получилась слишком большой для скачивания — отправьте её в Telegram.")
            return {"name": name, "content": base64.b64encode(blob).decode(), **info}

        @self.route("POST", "/api/backup/inspect")
        def backup_inspect(user, m, q, body):
            try:
                return backup_mod.inspect(backup_blob(body), str(body.get("password") or ""))
            except backup_mod.BackupError as e:
                raise ApiError(str(e))

        @self.route("POST", "/api/backup/restore")
        def backup_restore(user, m, q, body):
            from webapp import plugin_installer
            try:
                result = backup_mod.restore(backup_blob(body), str(body.get("password") or ""))
            except backup_mod.BackupError as e:
                raise ApiError(str(e))
            logger.info(f"Mini App: {user['id']} восстановил Cardinal из резервной копии — перезапуск.")
            # файлы уже на месте; перезапуск, чтобы Cardinal прочитал их заново (после ответа приложению)
            plugin_installer.restart(2.0)
            return {"ok": True, **result, "restart": True}

        @self.route("GET", "/api/audit")
        def audit_list(user, m, q, body):
            try:
                limit = max(1, min(1000, int(q.get("limit") or 300)))
            except ValueError:
                limit = 300
            return self.audit.read(q.get("kind") or "", q.get("q") or "", limit)

        @self.route("GET", "/api/logs")
        def logs_tail(user, m, q, body):
            """Хвост файла logs/log.log с фильтрами по уровню и автоматическим скрытием секретов."""
            try:
                limit = max(20, min(1500, int(q.get("limit") or 300)))
            except ValueError:
                limit = 300
            level = (q.get("level") or "").strip().upper()
            search = (q.get("q") or "").strip().lower()
            want_raw = q.get("raw") == "1"
            log_path = os.path.join("logs", "log.log")
            if not os.path.isfile(log_path):
                return {"entries": [], "counts": {"": 0, "E": 0, "W": 0, "I": 0, "D": 0}, "size": 0, "raw": ""}
            # Секреты, которые никогда не должны попадать в выдачу лога
            secrets = []
            try:
                for sec, key in (("FunPay", "golden_key"), ("Telegram", "token"), ("Telegram", "secretKeyHash")):
                    v = crd.MAIN_CFG.get(sec, key, fallback="").strip()
                    if len(v) >= 8 and v != "ХешСекретногоПароля":
                        secrets.append(v)
            except Exception:
                pass
            bot_tok_re = re.compile(r"\b\d{8,10}:[A-Za-z0-9_-]{30,}\b")
            gk_re = re.compile(r"(golden_key\s*[=:]\s*)[A-Za-z0-9]{16,}", re.I)

            def scrub(text: str) -> str:
                for s in secrets:
                    if s in text:
                        text = text.replace(s, "***")
                text = bot_tok_re.sub("***", text)
                text = gk_re.sub(r"\1***", text)
                return text

            max_bytes = 512 * 1024
            try:
                size = os.path.getsize(log_path)
                with open(log_path, "rb") as f:
                    if size > max_bytes:
                        f.seek(size - max_bytes)
                        f.readline()  # пропускаем обрезанную первую строку
                    chunk = f.read().decode("utf-8", errors="replace")
            except OSError as e:
                raise ApiError(f"Не удалось прочитать файл лога: {e}")

            chunk = scrub(chunk)
            line_re = re.compile(r"^\[([^\]]+)\]\[([^\]]+)\]\[(\d+)\]>\s*([A-Z]):\s*(.*)$")
            parsed: list[dict] = []
            for raw_line in chunk.splitlines():
                mm = line_re.match(raw_line)
                if mm:
                    ts, fname, lineno, lvl, msg = mm.groups()
                    norm_lvl = "E" if lvl in ("E", "C") else ("W" if lvl == "W" else ("I" if lvl == "I" else "D"))
                    parsed.append({"ts": ts, "src": f"{fname}:{lineno}", "lvl": norm_lvl, "msg": msg})
                elif parsed:
                    parsed[-1]["msg"] += "\n" + raw_line

            # Счётчики по всему прочитанному хвосту (до фильтра по уровню)
            counts = {"": len(parsed), "E": 0, "W": 0, "I": 0, "D": 0}
            for e in parsed:
                counts[e["lvl"]] = counts.get(e["lvl"], 0) + 1

            filtered = parsed
            if level in ("E", "W", "I", "D"):
                filtered = [e for e in filtered if e["lvl"] == level]
            if search:
                filtered = [e for e in filtered if search in e["msg"].lower() or search in e["src"].lower() or search in e["ts"].lower()]

            sliced = filtered[-limit:]
            sliced.reverse()  # новые сверху
            out = {"entries": sliced, "counts": counts, "size": size}
            if want_raw:
                out["raw"] = "\n".join(f"[{e['ts']}][{e['src']}] {e['lvl']}: {e['msg']}" for e in reversed(sliced))
            return out

        @self.route("GET", "/api/afk")
        def afk_get(user, m, q, body):
            return self._afk_status()

        @self.route("POST", "/api/afk")
        def afk_set(user, m, q, body):
            active = bool(body.get("active"))
            minutes = int(body.get("minutes") or 0)
            msg_txt = str(body.get("message") or "").strip()[:1000]
            cd = max(1, min(1440, int(body.get("cooldown") or 15)))
            with self._afk_lock:
                self._afk["active"] = active
                if msg_txt:
                    self._afk["message"] = msg_txt
                self._afk["cooldown"] = cd
                if active:
                    self._afk["until"] = int(time.time() + minutes * 60) if minutes > 0 else 0
                    self._afk["sent"] = 0
                    self._afk_replied.clear()
                else:
                    self._afk["until"] = 0
                self._save_afk()
            st = self._afk_status()
            ret = f" ({st['return_label']})" if st["until"] else ""
            self.audit.log(user, "settings",
                           f"Режим «Отошёл» {'включён' + ret if active else 'выключен'}")
            return st

        @self.route("GET", "/api/doctor")
        def system_doctor(user, m, q, body):
            """Диагностика системы: пинг FunPay/Telegram, туннель, CPU/RAM/диск, плагины, ошибки в логах."""
            import platform
            import shutil
            import requests as _req
            import webapp as _wa

            def ping_url(url: str, proxies=None) -> dict:
                t0 = time.perf_counter()
                try:
                    r = _req.head(url, timeout=4.0, allow_redirects=True, proxies=proxies,
                                  headers={"User-Agent": "CardinalPlus-Doctor/1.0"})
                    ms = int(round((time.perf_counter() - t0) * 1000))
                    # 2xx/3xx/401/403/405 означают, что сервер ответил по сети
                    ok = r.status_code < 500
                    st = "ok" if ok and ms < 1200 else ("warn" if ok else "err")
                    return {"ok": ok, "status": st, "ms": ms, "code": r.status_code}
                except Exception as e:
                    ms = int(round((time.perf_counter() - t0) * 1000))
                    return {"ok": False, "status": "err", "ms": ms, "error": e.__class__.__name__}

            fp_proxies = getattr(crd, "proxy", None) or None
            tg_proxies = None
            try:
                tp = crd.MAIN_CFG.get("Telegram", "proxy", fallback="").strip()
                if tp:
                    tg_proxies = {"http": tp, "https": tp}
            except Exception:
                pass

            pings: dict[str, dict] = {}
            def _run_ping(k, u, pr):
                pings[k] = ping_url(u, pr)
            t1 = threading.Thread(target=_run_ping, args=("funpay", "https://funpay.com/", fp_proxies), daemon=True)
            t2 = threading.Thread(target=_run_ping, args=("telegram", "https://api.telegram.org/", tg_proxies), daemon=True)
            t1.start(); t2.start()
            t1.join(timeout=4.5); t2.join(timeout=4.5)
            fp_p = pings.get("funpay") or {"ok": False, "status": "err", "ms": 0, "error": "Timeout"}
            tg_p = pings.get("telegram") or {"ok": False, "status": "err", "ms": 0, "error": "Timeout"}

            # Ресурсы: CPU, RAM, Диск
            cpu_pct = None
            ram_pct = None
            ram_used_gb = ram_total_gb = proc_mb = None
            try:
                import psutil
                cpu_pct = round(psutil.cpu_percent(interval=0.05), 1)
                vm = psutil.virtual_memory()
                ram_pct = round(vm.percent, 1)
                ram_used_gb = round((vm.total - vm.available) / (1024 ** 3), 1)
                ram_total_gb = round(vm.total / (1024 ** 3), 1)
                proc_mb = round(psutil.Process(os.getpid()).memory_info().rss / (1024 ** 2), 1)
            except Exception:
                pass

            disk_free_gb = disk_total_gb = disk_pct = None
            try:
                du = shutil.disk_usage(".")
                disk_free_gb = round(du.free / (1024 ** 3), 1)
                disk_total_gb = round(du.total / (1024 ** 3), 1)
                disk_pct = round((du.used / du.total) * 100, 1) if du.total else 0.0
            except Exception:
                pass

            # Туннель Cloudflare
            pub_url = _wa.get_public_url() or ""
            is_cf = "trycloudflare.com" in pub_url or bool(_wa._state.get("tunnel"))
            if pub_url:
                tun_st, tun_val, tun_hint = "ok", ("Cloudflare активен" if is_cf else "Свой домен"), "Mini App доступно снаружи"
            else:
                tun_st, tun_val, tun_hint = "warn", "Локальный режим", "Публичная ссылка ещё не получена или отключена"

            # Плагины и ошибки в хвосте лога
            pl_total = len(crd.plugins)
            pl_enabled = sum(1 for p in crd.plugins.values() if p.enabled)
            pl_warn = 0
            for u, p in crd.plugins.items():
                try:
                    if self._plugin_entry(u, p).get("warnings"):
                        pl_warn += 1
                except Exception:
                    pass

            log_size = 0
            log_errors = 0
            log_path = os.path.join("logs", "log.log")
            if os.path.isfile(log_path):
                try:
                    log_size = os.path.getsize(log_path)
                    with open(log_path, "rb") as f:
                        if log_size > 128 * 1024:
                            f.seek(log_size - 128 * 1024)
                            f.readline()
                        tail_txt = f.read().decode("utf-8", errors="replace")
                    log_errors = len(re.findall(r"\]>\s*[EC]:\s", tail_txt))
                except OSError:
                    pass

            old_mode = bool(getattr(crd, "old_mode_enabled", False))
            acc_ok = bool(crd.account and getattr(crd.account, "username", None))
            uptime_sec = max(0, int(time.time()) - int(getattr(crd, "start_time", time.time())))

            checks = [
                {
                    "id": "funpay", "title": "Связь с FunPay", "status": fp_p["status"],
                    "value": f"{fp_p['ms']} мс" if fp_p["ok"] else (fp_p.get("error") or f"HTTP {fp_p.get('code', '?')}"),
                    "hint": ("Прокси активен" if fp_proxies else "Прямое подключение") + ("" if acc_ok else " · аккаунт не авторизован"),
                },
                {
                    "id": "telegram", "title": "Telegram Bot API", "status": tg_p["status"],
                    "value": f"{tg_p['ms']} мс" if tg_p["ok"] else (tg_p.get("error") or f"HTTP {tg_p.get('code', '?')}"),
                    "hint": "Прокси для Telegram активен" if tg_proxies else "Прямое подключение",
                },
                {"id": "tunnel", "title": "Туннель Mini App", "status": tun_st, "value": tun_val, "hint": tun_hint},
                {
                    "id": "plugins", "title": "Плагины",
                    "status": "warn" if pl_warn else "ok",
                    "value": f"{pl_enabled} из {pl_total} вкл.",
                    "hint": f"Есть замечания у {pl_warn} плагинов" if pl_warn else "Конфликтов и ошибок не найдено",
                },
                {
                    "id": "chats", "title": "Режим получения чатов",
                    "status": "warn" if old_mode else "ok",
                    "value": "Старый режим" if old_mode else "Новый режим",
                    "hint": "Рекомендуется выключить старый режим в Настройках → Система" if old_mode else "Оптимально для плагинов и быстрых чатов",
                },
                {
                    "id": "logs", "title": "Ошибки в логах (хвост)",
                    "status": "warn" if log_errors >= 10 else "ok",
                    "value": f"{log_errors} ошибок",
                    "hint": f"Размер logs/log.log: {round(log_size / 1024 / 1024, 2) if log_size >= 1048576 else max(1, round(log_size / 1024))} {'МБ' if log_size >= 1048576 else 'КБ'}",
                },
            ]
            if not acc_ok:
                checks[0]["status"] = "err"

            overall = "err" if any(c["status"] == "err" for c in checks) else ("warn" if any(c["status"] == "warn" for c in checks) else "ok")
            ok_cnt = sum(1 for c in checks if c["status"] == "ok")
            py_ver = platform.python_version()
            os_name = f"{platform.system()} {platform.release()}".strip()

            report_lines = [
                f"Cardinal Plus {plus_version.VERSION} (FunPay Cardinal {crd.VERSION})",
                f"OS: {os_name} | Python: {py_ver} | Uptime: {uptime_sec // 3600}ч {(uptime_sec % 3600) // 60}м",
                f"Resources: CPU {cpu_pct if cpu_pct is not None else '—'}% | RAM {ram_used_gb}/{ram_total_gb} GB (Cardinal {proc_mb} MB) | Disk free {disk_free_gb} GB",
                "Checks:",
                *[f"  - [{c['status'].upper()}] {c['title']}: {c['value']} ({c['hint']})" for c in checks],
            ]
            return {
                "status": overall,
                "ok_count": ok_cnt,
                "total_checks": len(checks),
                "version": crd.VERSION,
                "plus_version": plus_version.VERSION,
                "python": py_ver,
                "os": os_name,
                "uptime": uptime_sec,
                "resources": {
                    "cpu": cpu_pct,
                    "ram_pct": ram_pct, "ram_used_gb": ram_used_gb, "ram_total_gb": ram_total_gb, "proc_mb": proc_mb,
                    "disk_pct": disk_pct, "disk_free_gb": disk_free_gb, "disk_total_gb": disk_total_gb,
                },
                "checks": checks,
                "report": "\n".join(report_lines),
            }

        @self.route("GET", "/api/plugins")
        def plugins(user, m, q, body):
            items = [self._plugin_entry(u, p) for u, p in crd.plugins.items()]
            items.sort(key=lambda x: (not x["pinned"], not x["has_ui"], x["name"].lower()))
            return {"plugins": items}

        @self.route("GET", "/api/plugins/updates")
        def plugin_updates_get(user, m, q, body):
            from webapp import plugin_updater
            if str(q.get("refresh") or "") in ("1", "true", "yes"):
                try:
                    return plugin_updater.check_updates(crd, force=True)
                except plugin_updater.UpdateError as e:
                    return {**plugin_updater.cached_updates(), "error": str(e)}
            return plugin_updater.cached_updates()

        @self.route("POST", "/api/plugins/updates/check")
        def plugin_updates_check(user, m, q, body):
            from webapp import plugin_updater
            try:
                return plugin_updater.check_updates(crd, force=True)
            except plugin_updater.UpdateError as e:
                raise ApiError(str(e), 400)

        @self.route("POST", "/api/plugins/updates/apply")
        def plugin_updates_apply(user, m, q, body):
            from webapp import plugin_updater
            try:
                if body.get("all"):
                    return plugin_updater.apply_all(crd, body.get("uuids"))
                uid = str(body.get("uuid") or "").strip()
                if not uid:
                    raise ApiError("Не указан UUID плагина.", 400)
                res = plugin_updater.apply_update(crd, uid)
                logger.info(f"Mini App: {user['id']} обновил плагин {res.get('name')} из SqeyeShop")
                if res.get("loaded") and res.get("uuid") in crd.plugins:
                    res["plugin"] = self._plugin_entry(res["uuid"], crd.plugins[res["uuid"]])
                return res
            except plugin_updater.UpdateError as e:
                raise ApiError(str(e), 400)

        @self.route("GET", "/api/plugins/updates/settings")
        def plugin_updates_settings_get(user, m, q, body):
            from webapp import plugin_updater
            return plugin_updater.get_settings()

        @self.route("POST", "/api/plugins/updates/settings")
        def plugin_updates_settings_set(user, m, q, body):
            from webapp import plugin_updater
            try:
                return plugin_updater.save_settings(body)
            except plugin_updater.UpdateError as e:
                raise ApiError(str(e), 400)

        @self.route("GET", "/api/plugins/stats-summary")
        def plugin_stats_summary(user, m, q, body):
            from webapp import plugin_stats
            return {"plugins": plugin_stats.summarize_plugins(crd)}

        @self.route("POST", "/api/plugins/reset-stats")
        def plugin_stats_reset(user, m, q, body):
            from webapp import plugin_stats
            try:
                return plugin_stats.reset_plugins(crd, body.get("uuids") or [])
            except ValueError as e:
                raise ApiError(str(e), 400)

        @self.route("POST", "/api/plugins/inspect")
        def plugin_inspect(user, m, q, body):
            from webapp import plugin_installer
            try:
                return plugin_installer.inspect(crd, str(body.get("filename") or ""), body.get("source"), body.get("expect_uuid"))
            except plugin_installer.InstallError as e:
                raise ApiError(str(e), 400)

        @self.route("POST", "/api/plugins/install")
        def plugin_install(user, m, q, body):
            from webapp import plugin_installer
            try:
                result = plugin_installer.install(crd, str(body.get("filename") or ""), body.get("source"), body.get("expect_uuid"))
            except plugin_installer.InstallError as e:
                raise ApiError(str(e), 400)
            logger.info(f"Mini App: {user['id']} {'обновил' if result['update'] else 'установил'} плагин {result['name']}")
            if result["loaded"]:
                result["plugin"] = self._plugin_entry(result["uuid"], crd.plugins[result["uuid"]])
            return result

        @self.route("GET", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/backups")
        def plugin_backups(user, m, q, body):
            from webapp import plugin_installer
            self._get_plugin(m["uuid"])
            return {"backups": plugin_installer.backups(crd, m["uuid"])}

        @self.route("POST", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/rollback")
        def plugin_rollback(user, m, q, body):
            from webapp import plugin_installer
            self._get_plugin(m["uuid"])
            try:
                result = plugin_installer.rollback(crd, m["uuid"], str(body.get("file") or ""))
            except plugin_installer.InstallError as e:
                raise ApiError(str(e), 400)
            logger.info(f"Mini App: {user['id']} вернул прошлую версию плагина {result['name']} (v{result['version']})")
            return result

        @self.route("POST", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/delete")
        def plugin_delete(user, m, q, body):
            from webapp import plugin_installer
            try:
                result = plugin_installer.delete(crd, m["uuid"])
            except plugin_installer.InstallError as e:
                raise ApiError(str(e), 404)
            logger.info(f"Mini App: {user['id']} удалил плагин {result['name']}")
            return {"ok": True, **result}

        @self.route("POST", "/api/restart")
        def restart_cardinal(user, m, q, body):
            from webapp import plugin_installer
            logger.info(f"Mini App: {user['id']} перезапускает Cardinal.")
            plugin_installer.restart()
            return {"ok": True}

        @self.route("POST", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/toggle")
        def toggle_plugin(user, m, q, body):
            uuid = m["uuid"]
            p = self._get_plugin(uuid)
            if bool(body.get("enabled", not p.enabled)) != p.enabled:
                crd.toggle_plugin(uuid)
                logger.info(f"Mini App: {user['id']} {'включил' if p.enabled else 'выключил'} плагин {p.name}")
            return {"ok": True, "enabled": p.enabled}

        @self.route("GET", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})")
        def plugin_detail(user, m, q, body):
            uuid = m["uuid"]
            p = self._get_plugin(uuid)
            spec = plugin_api.get_webapp_spec(p.plugin) or {}
            schema = spec.get("settings") or []
            values = plugin_api.bind_schema(uuid, schema).all() if schema else {}
            if schema and callable(spec.get("values")):  # плагин хранит настройки в своём конфиге
                try:
                    values = {**values, **(spec["values"](crd) or {})}
                except Exception:
                    logger.error(f"Mini App: ошибка в WEBAPP['values'] плагина {p.name}")
                    logger.debug("TRACEBACK", exc_info=True)
            return {
                **self._plugin_entry(uuid, p),
                "settings": plugin_api.public_schema(schema),
                "values": values,
                "page_url": f"/plugin/{uuid}/page" if plugin_api.has_page(spec) else None,
                "page_title": str(spec.get("page_title") or "Страница плагина"),
                "page_first": bool(spec.get("page_first")),
            }

        @self.route("POST", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/settings")
        def plugin_set(user, m, q, body):
            uuid = m["uuid"]
            p = self._get_plugin(uuid)
            spec = plugin_api.get_webapp_spec(p.plugin) or {}
            schema = spec.get("settings") or []
            key = body.get("key")
            field = next((f for f in schema if f.get("key") == key and f.get("type") != "section"), None)
            if field is None:
                raise ApiError("Неизвестная настройка.")
            try:
                value = plugin_api.coerce_value(field, body.get("value"))
            except ValueError as e:
                raise ApiError(str(e))
            if callable(spec.get("save")):  # плагин сам сохраняет значение в свой конфиг
                try:
                    spec["save"](crd, key, value)
                except ValueError as e:
                    raise ApiError(str(e))
            else:
                plugin_api.bind_schema(uuid, schema).set(key, value)
            on_change = spec.get("on_change")
            if callable(on_change):
                try:
                    on_change(crd, key, value)
                except Exception:
                    logger.error(f"Mini App: ошибка в on_change плагина {p.name}")
                    logger.debug("TRACEBACK", exc_info=True)
            return {"ok": True, "value": value}

        @self.route("POST", r"/api/plugins/(?P<uuid>[0-9a-fA-F-]{36})/call/(?P<name>[A-Za-z0-9_\-]+)")
        def plugin_call(user, m, q, body):
            p = self._get_plugin(m["uuid"])
            if not p.enabled:
                raise ApiError("Плагин выключен.", 409)
            spec = plugin_api.get_webapp_spec(p.plugin) or {}
            func = plugin_api.get_route(spec, m["name"])
            if func is None:
                raise ApiError("Метод плагина не найден.", 404)
            try:
                result = func(crd, body)
            except ApiError:
                raise
            except ValueError as e:  # понятная ошибка для пользователя (неверный ввод и т.п.)
                raise ApiError(str(e), 400)
            except Exception as e:
                logger.error(f"Mini App: ошибка в методе {m['name']} плагина {p.name}")
                logger.debug("TRACEBACK", exc_info=True)
                raise ApiError(f"Ошибка плагина: {e}", 500)
            return {"ok": True, "result": result}


class _Handler(BaseHTTPRequestHandler):
    webapp: WebApp
    server_version = "CardinalPlus"
    sys_version = ""

    def log_message(self, fmt, *args):
        if "/api/pulse" in str(args[0] if args else ""):
            return   # приложение спрашивает это каждые несколько секунд — не засоряем журнал
        logger.debug("Mini App HTTP: " + fmt % args)

    # ---------- ответы ----------
    def _send(self, status: int, body: bytes, content_type: str, extra: dict | None = None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if content_type.startswith("text/html"):
            # Встраивать страницу можно только самому приложению и веб-версии Telegram (защита от кликджекинга).
            self.send_header("Content-Security-Policy",
                             "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status: int, data: Any):
        body = json.dumps(data, ensure_ascii=False, default=str).encode("utf-8")
        self._send(status, body, "application/json; charset=utf-8", {"Cache-Control": "no-store"})

    def _file(self, path: str, cache: bool = True):
        try:
            with open(path, "rb") as f:
                data = f.read()
        except OSError:
            return self._json(404, {"error": "Не найдено"})
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript",):
            ctype += "; charset=utf-8"
        self._send(200, data, ctype, {"Cache-Control": "no-cache" if not cache else "public, max-age=60"})

    # ---------- обработка ----------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def _dispatch(self, method: str):
        parsed = urlparse(self.path)
        path = parsed.path
        if path.startswith("/api/"):
            return self._api(method, path, parsed.query)
        if method not in ("GET", "HEAD"):
            return self._json(405, {"error": "Метод не поддерживается"})

        if path == "/login":
            return self._login(parsed.query)

        m = re.match(r"^/plugin/([0-9a-fA-F-]{36})/page$", path)
        if m:
            return self._plugin_page(m.group(1))

        if path in ("/", "/index.html"):
            return self._file(os.path.join(STATIC_DIR, "index.html"), cache=False)
        if path.startswith("/static/"):
            rel = os.path.normpath(path[len("/static/"):]).replace("\\", "/")
            if rel.startswith("..") or os.path.isabs(rel):
                return self._json(404, {"error": "Не найдено"})
            return self._file(os.path.join(STATIC_DIR, rel), cache=False)
        return self._json(404, {"error": "Не найдено"})

    def _plugin_page(self, uuid: str):
        p = self.webapp.cardinal.plugins.get(uuid)
        spec = plugin_api.get_webapp_spec(p.plugin) if p else None
        if not spec or not plugin_api.has_page(spec):
            return self._json(404, {"error": "У плагина нет страницы"})
        if isinstance(spec.get("page_html"), str):  # страница встроена прямо в .py плагина
            return self._send(200, spec["page_html"].encode("utf-8"), "text/html; charset=utf-8",
                              {"Cache-Control": "no-cache"})
        plugins_dir = os.path.realpath("plugins")
        page = os.path.realpath(os.path.join(os.path.dirname(p.path), spec["page"]))
        if not page.startswith(plugins_dir + os.sep):
            return self._json(403, {"error": "Страница плагина должна лежать в папке plugins"})
        self._file(page, cache=False)

    def _is_https(self) -> bool:
        return self.headers.get("X-Forwarded-Proto", "").lower() == "https" or '"https"' in self.headers.get("Cf-Visitor", "")

    def _session_cookie(self, value: str, max_age: int) -> str:
        cookie = f"{sessions.COOKIE_NAME}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}"
        return cookie + ("; Secure" if self._is_https() else "")

    def _login(self, query: str):
        token = (parse_qs(query).get("t") or [""])[0]
        result = sessions.redeem_login_token(token)
        tg = self.webapp.cardinal.telegram
        if result is None or tg is None or result[1] not in tg.authorized_users:
            html = ("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
                    "<title>Cardinal+</title><body style=\"font-family:system-ui,sans-serif;background:#0b0c10;color:#f3f4f6;"
                    "display:grid;place-items:center;height:100vh;margin:0;text-align:center\"><div>"
                    "<div style=\"font-size:22px;font-weight:700;margin-bottom:8px\">Ссылка недействительна</div>"
                    "<div style=\"color:#a7adb8\">Ссылка одноразовая и живёт 5 минут.<br>Отправьте боту <b>/web</b>, "
                    "чтобы получить новую.</div></div></body>")
            return self._send(403, html.encode("utf-8"), "text/html; charset=utf-8", {"Cache-Control": "no-store"})
        session, user_id = result
        logger.info(f"Mini App: вход из браузера (Telegram ID {user_id}).")
        self.send_response(302)
        self.send_header("Location", "/")
        self.send_header("Set-Cookie", self._session_cookie(session, sessions.SESSION_TTL))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _audit(self, user: dict, path: str, body: dict, result) -> None:
        """Запись в журнал действий (без текстов сообщений и паролей)."""
        try:
            desc = self.webapp.audit.describe(path, body, result)
            if desc:
                self.webapp.audit.add(user, *desc)
        except Exception:
            logger.debug("TRACEBACK", exc_info=True)

    def _api(self, method: str, path: str, query: str):
        if path == "/api/logout" and method == "POST":
            sessions.delete_session(read_cookie(self.headers, sessions.COOKIE_NAME))
            body = b'{"ok": true}'
            return self._send(200, body, "application/json; charset=utf-8",
                              {"Set-Cookie": self._session_cookie("", 0), "Cache-Control": "no-store"})
        q = {k: v[0] for k, v in parse_qs(query).items()}
        q["_host"] = self.headers.get("Host", "")
        body: dict = {}
        if method == "POST":
            length = int(self.headers.get("Content-Length") or 0)
            if length > (MAX_BACKUP_BODY if path in BACKUP_ROUTES else MAX_BODY):
                return self._json(413, {"error": "Слишком большой запрос"})
            raw = self.rfile.read(length) if length else b""
            if raw:
                try:
                    body = json.loads(raw.decode("utf-8"))
                except ValueError:
                    return self._json(400, {"error": "Некорректный JSON"})
                if not isinstance(body, dict):
                    return self._json(400, {"error": "Ожидается объект JSON"})

        for r_method, pattern, func in self.webapp.routes:
            match = pattern.match(path)
            if not match or r_method != method:
                continue
            try:
                user = self.webapp.authorize(self.headers)
                result = func(user, match.groupdict(), q, body)
                if method == "POST":
                    self._audit(user, path, body, result)
                return self._json(200, result)
            except ApiError as e:
                return self._json(e.status, {"error": str(e)})
            except Exception as e:
                if type(e).__name__ == "AccountNotInitiatedError":
                    # Cardinal только что запустился и ещё входит в FunPay: приложение подождёт и повторит запрос само
                    return self._json(425, {"error": "Cardinal подключается к FunPay — подождите несколько секунд.", "restarting": True})
                logger.error(f"Mini App: ошибка при обработке {method} {path}")
                logger.debug(traceback.format_exc())
                return self._json(500, {"error": "Внутренняя ошибка Cardinal"})
        return self._json(404, {"error": "Метод API не найден"})
