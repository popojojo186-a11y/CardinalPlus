<div align="center">

<img src="webapp/static/logo.svg" alt="Cardinal Plus" width="76" height="76">

# Cardinal Plus

**FunPay Cardinal с современным приложением прямо в Telegram.**
Заказы, чаты с покупателями, лоты, отзывы, склад автовыдачи, аналитика и плагины — в одном окне на телефоне с панелью **Liquid Glass** и в расширенной **Панели** на компьютере.

[![Release](https://img.shields.io/github/v/release/popojojo186-a11y/CardinalPlus?label=%D0%B2%D0%B5%D1%80%D1%81%D0%B8%D1%8F&color=2563EB&style=for-the-badge)](https://github.com/popojojo186-a11y/CardinalPlus/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/popojojo186-a11y/CardinalPlus/ci.yml?label=CI&style=for-the-badge)](https://github.com/popojojo186-a11y/CardinalPlus/actions/workflows/ci.yml)
[![Downloads](https://img.shields.io/github/downloads/popojojo186-a11y/CardinalPlus/total?label=%D1%81%D0%BA%D0%B0%D1%87%D0%B8%D0%B2%D0%B0%D0%BD%D0%B8%D0%B9&color=10B981&style=for-the-badge)](https://github.com/popojojo186-a11y/CardinalPlus/releases)
[![Telegram Shop](https://img.shields.io/badge/%D0%9F%D0%BB%D0%B0%D0%B3%D0%B8%D0%BD%D1%8B-%40sqeyeshopbot-0EA5E9?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/sqeyeshopbot)

<br>

<img src="docs/media/themes-preview.gif" alt="Cardinal Plus — смена тем: Aero Синий (светлая и тёмная), Aero Cardinal и Классика" width="100%">

<sub><b>Aero Синий (светлая / тёмная)</b> · <b>Aero Cardinal (красно-чёрная)</b> · <b>Классика Cardinal</b> — переключаются в 1 клик в персонализации</sub>

</div>

<br>

> ⚠️ **Неофициальная сборка.** Cardinal Plus построен на [FunPay Cardinal](https://github.com/sidor0912/FunPayCardinal),
> автор оригинала — **sidor0912** ([GitHub](https://github.com/sidor0912) · [Telegram](https://t.me/sidor0912)).
> Автор Cardinal не выпускал эту сборку, не отвечает за неё и не поддерживает её. С вопросами по Cardinal Plus
> пишите в [Issues этого репозитория](https://github.com/popojojo186-a11y/CardinalPlus/issues), а не в чат FunPay Cardinal.

---

## ⬇️ Скачать

**[Последняя версия → Releases](https://github.com/popojojo186-a11y/CardinalPlus/releases/latest)** — скачайте архив `CardinalPlus-….zip`.

- Не нужны ни свой сервер, ни домен: Cardinal Plus сам открывает бесплатный туннель Cloudflare, а кнопка **«Cardinal+»** в боте обновляется автоматически.
- Работает на **Windows** и **Linux** (Ubuntu / Mint / VPS).

---

## 📱 Мобильная версия и Liquid Glass

Полноценное управление магазином с телефона прямо внутри Telegram Mini App: нижняя панель со скользящей стеклянной линзой **Liquid Glass**, живой баланс, быстрые шаблоны ответов и управление плагинами одной рукой.

<div align="center">
  <img src="docs/media/mobile-showcase.png" alt="Мобильная версия Cardinal Plus — Главная, Чаты и Плагины" width="100%">
</div>

---

## ✨ Обзор разделов

Всё, что умеет обычный FunPay Cardinal (автовыдача, автоответы, автоподнятие, плагины), работает как раньше — а сверху добавлена быстрая панель управления с динамическим обновлением без перезагрузки страницы.

<div align="center">
  <img src="docs/media/sections-tour.gif" alt="Обзор разделов Cardinal Plus: Заказы, Чаты, Статистика и Плагины" width="100%">
</div>

<br>

| Раздел | Возможности |
| :--- | :--- |
| **🏠 Главная** | Живой баланс FunPay (₽ / $ / € и доступно к выводу), выручка, прибыль, 7-дневный график, статус автоматизации и чаты, ожидающие ответа. |
| **📦 Заказы** | Расширенные фильтры (статус, период, категория, диапазон суммы, сортировка), сводные итоги по выборке и выгрузка в Excel-совместимый **CSV** в 1 клик. |
| **💬 Чаты** | 3-колоночная панель на ПК (список · переписка · карточка покупателя), фильтры **«Непрочитанные / С заказом / Ждут»**, поиск по архиву и **быстрые шаблоны в 1 клик**. |
| **📊 Статистика** | Aero-графики выручки и заказов по дням, неделям и месяцам, сравнение с предыдущим периодом, чистая прибыль с учётом себестоимости и топ лотов. |
| **🏷 Лоты и склад** | Фильтры по категории, статусу и цене, массовое редактирование цен, копирование лотов, расписание и склад автовыдачи. |
| **🧩 Плагины** | Сводная KPI-панель, поиск по `/командам` и автору, установка `.py` с проверкой кода, обновление в 1 клик, откат на прошлую версию и собственный UI плагинов. |
| **🎨 Персонализация** | **6 режимов оформления** (Aero Синий, Aero Cardinal, Классика × светлая / тёмная), выбор округлых шрифтов (по умолчанию **Nunito**) и анимированные фоны (волны, призмы, сетка). |
| **⚡ Поиск `Ctrl+K` и логи** | Мгновенная командная палитра `Ctrl+K` (переход к разделам, чатам, плагинам и темам), **живые логи Cardinal** с фильтром ошибок и автоскрытием секретов. |
| **🔔 Звук, Push и шаблоны** | Звуковые и браузерные уведомления о новых заказах и сообщениях, конструктор автоответов и шаблонов с кликабельными переменными и живым предпросмотром. |
| **🔄 Автообновление** | Бот сам сообщает о новой версии — обновиться можно одной кнопкой в приложении или командой `/update`. Ваши настройки, ключи и плагины не затрагиваются. |

<details>
<summary><b>📸 Посмотреть статичные скриншоты тем в полном разрешении</b></summary>
<br>

**Aero Синий — светлая тема**
<img src="docs/media/desktop-aero-light.png" alt="Aero Синий — светлая тема" width="100%">

**Aero Синий — тёмная тема**
<img src="docs/media/desktop-aero-dark.png" alt="Aero Синий — тёмная тема" width="100%">

**Aero Cardinal — красно-чёрная тема**
<img src="docs/media/desktop-cardinal-dark.png" alt="Aero Cardinal — красно-чёрная тема" width="100%">

</details>

---

## 🚀 Установка за 2 минуты

### Windows
1. Установите [Python](https://www.python.org/downloads/) (обязательно поставьте галочку **«Add Python to PATH»**).
2. Распакуйте архив `CardinalPlus-….zip`, запустите `Setup.bat`, затем `Start.bat`.
3. Введите данные первой настройки: `golden_key` FunPay, токен бота от `@BotFather` (имя бота должно начинаться с `funpay`) и пароль. После закрытия окна запустите `Start.bat` ещё раз.
4. Откройте своего бота в Telegram, отправьте `/start`, введите пароль — и нажмите кнопку **«Cardinal+»**.

### Linux (Ubuntu / Linux Mint / VPS)
```bash
bash start.sh      # сам поставит зависимости и запустит Cardinal Plus
bash autostart.sh  # настроит автозапуск через systemd
```

> Подробная инструкция и ответы на частые вопросы — в [`README_Install.md`](README_Install.md).

---

## 🛍 Плагины для Cardinal Plus

Любой обычный плагин FunPay Cardinal работает без изменений. Плагины с поддержкой Cardinal Plus получают собственную страницу и настройки в Aero-стиле прямо внутри приложения (документация для разработчиков — в `webapp/PLUGINS.md`).

Готовые плагины (**Steam Guard Sender**, **Sqeye Stars**, **Sqeye Gifts**, **Sqeye Premium**, **Sqeye Rent**, **Sqeye AutoSMM**) — в магазине в Telegram: **[@sqeyeshopbot](https://t.me/sqeyeshopbot)**.

---

## 🔒 Ваши данные

Cardinal Plus работает локально на вашем компьютере или сервере. `golden_key`, токен бота, настройки и переписка хранятся только у вас (папки `configs/` и `storage/`) и никуда не отправляются.

## ❤️ Благодарности

Огромное спасибо **sidor0912** и сообществу FunPay Cardinal — без них этого проекта не было бы.

- Оригинал: [github.com/sidor0912/FunPayCardinal](https://github.com/sidor0912/FunPayCardinal)
- Автор оригинала: [github.com/sidor0912](https://github.com/sidor0912) · [t.me/sidor0912](https://t.me/sidor0912)
- Чат FunPay Cardinal: [t.me/funpay_cardinal](https://t.me/funpay_cardinal)
