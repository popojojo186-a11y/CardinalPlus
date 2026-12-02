"""
Тикеты в поддержку FunPay (support.funpay.com) от имени продавца.

Вход — тем же ключом, что у Cardinal (golden_key): FunPay выдаёт одноразовую ссылку в поддержку (SSO),
поддержка заводит свою сессию. Сессии FunPay и поддержки держим раздельно: у обеих cookie называется
PHPSESSID, и если поддержке уйдёт чужой, она будет бесконечно отправлять обратно на вход.

Используется автоматизацией Cardinal+: «Тикет в поддержку» — попросить FunPay подтвердить заказы,
которые покупатели забыли подтвердить.
"""
from __future__ import annotations

import html
import logging
import re

import requests

logger = logging.getLogger("FPC.webapp")

SUPPORT = "https://support.funpay.com"
SSO_URL = "https://funpay.com/support/sso?return_to=%2Ftickets%2Fnew%2F1"
FORM_URL = SUPPORT + "/tickets/new/1"
CREATE_URL = SUPPORT + "/tickets/create/1"
ROLE_SELLER = "2"            # «Продавец»
TOPIC_NOT_CONFIRMED = "201"  # «Покупатель забыл подтвердить заказ»
DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
TIMEOUT = 25


class TicketError(Exception):
    pass


def _session(account) -> requests.Session:
    s = requests.Session()
    s.headers["User-Agent"] = getattr(account, "user_agent", None) or DEFAULT_UA
    s.headers["Accept-Language"] = "ru-RU,ru;q=0.9,en;q=0.8"
    proxy = getattr(account, "proxy", None)
    if proxy:
        s.proxies.update(proxy)
    return s


def login(account) -> requests.Session:
    """Войти в поддержку FunPay. Возвращает сессию поддержки."""
    fp = _session(account)
    fp.cookies.set("golden_key", account.golden_key, domain="funpay.com")
    try:
        r = fp.get(SSO_URL, allow_redirects=False, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise TicketError(f"FunPay не ответил ({e.__class__.__name__})")
    loc = r.headers.get("Location", "")
    if r.status_code == 403 or "jwt=" not in loc:
        raise TicketError("FunPay не пустил в поддержку — возможно, устарел golden_key")
    sp = _session(account)
    try:
        r = sp.get(loc, allow_redirects=False, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise TicketError(f"Поддержка FunPay не ответила ({e.__class__.__name__})")
    if not any(c.name == "PHPSESSID" for c in sp.cookies):
        raise TicketError("Поддержка FunPay не открыла сессию — попробуйте позже")
    return sp


def _form_token(sp: requests.Session) -> str:
    try:
        r = sp.get(FORM_URL, allow_redirects=False, timeout=TIMEOUT)
    except requests.RequestException as e:
        raise TicketError(f"Поддержка FunPay не ответила ({e.__class__.__name__})")
    if r.status_code != 200:
        raise TicketError("Поддержка FunPay не открыла форму обращения")
    m = re.search(r'id="ticket__token"[^>]*value="([^"]+)"', r.text) or re.search(r'value="([^"]+)"[^>]*id="ticket__token"', r.text)
    if not m:
        raise TicketError("Форма поддержки FunPay изменилась — нужна новая версия Cardinal Plus")
    return html.unescape(m.group(1))


def _errors(page: str) -> list[str]:
    """Тексты ошибок формы (если поддержка вернула форму обратно)."""
    found = re.findall(r'class="[^"]*(?:invalid-feedback|form-error|alert-danger)[^"]*"[^>]*>(.*?)</', page, re.S)
    return [html.unescape(re.sub(r"<[^>]+>", " ", t)).strip() for t in found if re.sub(r"<[^>]+>", "", t).strip()][:3]


def body_html(text: str) -> str:
    lines = [html.escape(line) for line in str(text or "").strip().splitlines()]
    return '<p dir="auto">' + "<br>".join(lines) + "</p>"


def send_not_confirmed(account, username: str, order_ids: list[str], text: str) -> str:
    """Отправить тикет «Покупатель забыл подтвердить заказ». Возвращает адрес тикета (или пустую строку)."""
    if not order_ids:
        raise TicketError("Нет заказов для тикета")
    sp = login(account)
    token = _form_token(sp)
    data = {
        "ticket[fields][1]": username,
        "ticket[fields][2]": str(order_ids[0]).lstrip("#"),
        "ticket[fields][3]": ROLE_SELLER,
        "ticket[fields][5]": TOPIC_NOT_CONFIRMED,
        "ticket[comment][body_html]": body_html(text),
        "ticket[comment][attachments]": "",
        "ticket[_token]": token,
        "ticket[submit]": "",      # кнопка «Отправить» — браузер тоже передаёт её имя
    }
    try:
        r = sp.post(CREATE_URL, data=data, allow_redirects=False, timeout=TIMEOUT,
                    headers={"Origin": SUPPORT, "Referer": FORM_URL})
    except requests.RequestException as e:
        raise TicketError(f"Поддержка FunPay не ответила ({e.__class__.__name__})")
    loc = r.headers.get("Location", "")
    if r.status_code in (301, 302, 303) and "/tickets/" in loc and "/tickets/new" not in loc:
        return loc if loc.startswith("http") else SUPPORT + loc
    errors = _errors(r.text or "")
    if errors:
        raise TicketError("Поддержка не приняла обращение: " + "; ".join(errors))
    raise TicketError(f"Поддержка не приняла обращение (ответ {r.status_code})")
