(() => {
    "use strict";

    const tg = window.Telegram && window.Telegram.WebApp;
    const inTelegram = !!(tg && tg.initData);
    const root = document.documentElement;
    let booted = false;

    // ---------- персонализация: дизайн, тема, фон, шрифты ----------
    const CP_FONTS = [
        { id: "Nunito",            spec: "Nunito:wght@400;500;600;700;800",            group: "Округлые без острых углов", tag: "по умолч.", note: "Мягкие скруглённые штрихи, уютный и чистый UI" },
        { id: "M PLUS Rounded 1c", spec: "M+PLUS+Rounded+1c:wght@400;500;700;800",     group: "Округлые без острых углов", tag: "Wii / Aero", note: "Японский округлый · чистый вайб Frutiger Aero" },
        { id: "Comfortaa",         spec: "Comfortaa:wght@400;500;600;700",             group: "Округлые без острых углов", tag: "0 углов",    note: "Чистая круглая геометрия, классика Aero" },
        { id: "Rubik",             spec: "Rubik:wght@400;500;600;700;800",             group: "Округлые без острых углов", tag: "цифры+",     note: "Мягко скруглённые углы, плотный для дашборда" },
        { id: "Geologica",         spec: "Geologica:wght@400;500;600;700;800",         group: "Обтекаемый минимализм",     tag: "плавный",    note: "Мягкие овалы, чистый современный вид" },
        { id: "Onest",             spec: "Onest:wght@400;500;600;700;800",             group: "Обтекаемый минимализм",     tag: "кириллица",  note: "Создан под русский UI, аккуратный минимализм" },
        { id: "Sofia Sans",        spec: "Sofia+Sans:wght@400;500;600;700;800",        group: "Обтекаемый минимализм",     tag: "тёплый",     note: "Обтекаемый гротеск с мягкими контурами" },
        { id: "Manrope",           spec: "Manrope:wght@400;500;600;700;800",           group: "Обтекаемый минимализм",     tag: "чёткий",     note: "Полукруглый минимализм и ровные цифры" },
        { id: "Mulish",            spec: "Mulish:wght@400;500;600;700;800",            group: "Обтекаемый минимализм",     tag: "воздух",     note: "Лёгкий и гладкий, без резких граней" },
        { id: "Golos Text",        spec: "Golos+Text:wght@400;500;600;700;800",        group: "Обтекаемый минимализм",     tag: "спокойный",  note: "Плавный гуманистический интерфейсный шрифт" },
        { id: "Exo 2",             spec: "Exo+2:wght@400;500;600;700;800",             group: "Aero Tech",                 tag: "Aero Tech",  note: "Органично-обтекаемый технологичный силуэт" },
        { id: "Jura",              spec: "Jura:wght@400;500;600;700",                  group: "Aero Tech",                 tag: "Sony HUD",   note: "Скруглённые контуры в стиле PS / Wii" },
        { id: "Inter",             spec: "Inter:wght@400;500;600;700;800",             group: "Классический",              tag: "старый",     note: "Стандартный шрифт оригинального Cardinal+" },
    ];
    const CP_BGS = [
        { id: "waves",  name: "Стеклянные волны",   note: "Плавные Aero-ленты" },
        { id: "prisms", name: "Скруглённые призмы", note: "Матовые фигуры" },
        { id: "grid",   name: "Сетка и дуги",       note: "Точки + волна" },
        { id: "plain",  name: "Без фигур",          note: "Чистый фон" },
    ];
    const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
    const lsPageSize = (k, opts, def) => { const v = Number(lsGet(k, String(def))); return opts.includes(v) ? v : def; };
    function paginate(list, page, size) {
        const total = list.length, pages = Math.max(1, Math.ceil(total / size));
        const p = Math.min(Math.max(1, Number(page) || 1), pages);
        const from = (p - 1) * size;
        return { slice: list.slice(from, from + size), total, page: p, pages, from: total ? from + 1 : 0, to: Math.min(total, from + size) };
    }
    function pagerHtml(key, pg, size, opts, compact = false) {
        if (!pg || (pg.total <= opts[0] && pg.pages <= 1)) return "";
        const { page, pages, total, from, to } = pg;
        const nums = [];
        if (pages <= 7) { for (let i = 1; i <= pages; i++) nums.push(i); }
        else {
            nums.push(1);
            if (page > 3) nums.push("…");
            for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i++) nums.push(i);
            if (page < pages - 2) nums.push("…");
            nums.push(pages);
        }
        const nav = pages > 1 ? `<div class="pg-btns">
            <button type="button" class="pg-btn" data-pg="${key}:${page - 1}" ${page <= 1 ? "disabled" : ""}>←</button>
            ${nums.map((n) => n === "…" ? `<span class="pg-dots">…</span>` : `<button type="button" class="pg-btn${n === page ? " on" : ""}" data-pg="${key}:${n}">${n}</button>`).join("")}
            <button type="button" class="pg-btn" data-pg="${key}:${page + 1}" ${page >= pages ? "disabled" : ""}>→</button>
        </div>` : "";
        const sizes = opts.length > 1 ? `<div class="pg-sizes"><span>По:</span>${opts.map((n) => `<button type="button" class="pg-btn${n === size ? " on" : ""}" data-ps="${key}:${n}">${n}</button>`).join("")}</div>` : "";
        return `<div class="pager${compact ? " compact" : ""}"><span>Показаны <b>${from}–${to}</b> из <b>${total}</b></span>${nav}${sizes}</div>`;
    }
    function bindPager(rootEl, key, onPage, onSize, scrollEl = null) {
        if (!rootEl) return;
        rootEl.querySelectorAll(`[data-pg^="${key}:"]`).forEach((b) => b.addEventListener("click", () => {
            const p = Number(b.dataset.pg.split(":")[1]);
            if (!p) return;
            haptic("light");
            onPage(p);
            if (scrollEl && scrollEl.getBoundingClientRect().top < 0) scrollEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }));
        if (onSize) rootEl.querySelectorAll(`[data-ps^="${key}:"]`).forEach((b) => b.addEventListener("click", () => {
            const s = Number(b.dataset.ps.split(":")[1]);
            if (!s) return;
            haptic("light");
            onSize(s);
        }));
    }
    const getDesign = () => { const v = lsGet("cp_design", "aero"); return (v === "classic" || v === "aero-red") ? v : "aero"; };
    const isAero = () => getDesign() !== "classic";
    const getAccent = () => getDesign() === "aero-red" ? "cardinal" : "blue";
    const getThemePref = () => { const v = lsGet("cp_theme", "auto"); return (v === "light" || v === "dark") ? v : "auto"; };
    const getBg = () => { const v = lsGet("cp_bg", "waves"); return CP_BGS.some((b) => b.id === v) ? v : "waves"; };
    const getFont = () => lsGet("cp_font", getDesign() === "classic" ? "Inter" : "Nunito");

    const loadedFonts = new Set(["Nunito", "Inter"]);
    function ensureFontLoaded(name) {
        if (!name || loadedFonts.has(name)) return;
        const entry = CP_FONTS.find((f) => f.id === name);
        if (!entry) return;
        loadedFonts.add(name);
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = `https://fonts.googleapis.com/css2?family=${entry.spec}&display=swap`;
        document.head.appendChild(link);
    }
    function preloadAllFonts() {
        const missing = CP_FONTS.filter((f) => !loadedFonts.has(f.id));
        if (!missing.length) return;
        missing.forEach((f) => loadedFonts.add(f.id));
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "https://fonts.googleapis.com/css2?" + missing.map((f) => `family=${f.spec}`).join("&") + "&display=swap";
        document.head.appendChild(link);
    }
    function applyFont(name) {
        const font = name || getFont();
        ensureFontLoaded(font);
        root.dataset.font = font;
        root.style.setProperty("--font", `"${font}", "Nunito", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif`);
        if (booted) { redrawCharts(); setTimeout(updateHeroCutout, 40); }
    }
    function bgSvgFor(id, dark, p = "m", accent = getAccent()) {
        const red = accent === "cardinal";
        const strokeHi = dark
            ? (red ? "rgba(255,155,168,0.20)" : "rgba(180,218,255,0.22)")
            : "rgba(255,255,255,0.92)";
        const blue1 = dark
            ? (red ? "rgba(240,53,75,0.20)" : "rgba(38,108,240,0.22)")
            : (red ? "rgba(240,53,75,0.11)" : "rgba(22,97,232,0.11)");
        const blue2 = dark
            ? (red ? "rgba(255,106,61,0.14)" : "rgba(76,147,255,0.14)")
            : (red ? "rgba(255,106,61,0.12)" : "rgba(75,150,255,0.13)");
        const leaf1 = dark
            ? (red ? "rgba(255,130,90,0.10)" : "rgba(50,199,102,0.12)")
            : (red ? "rgba(255,120,85,0.08)" : "rgba(34,180,85,0.09)");
        const glass = dark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.58)";
        if (id === "waves") {
            return `<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
                <defs>
                    <linearGradient id="${p}_wG1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${blue1}"/><stop offset="60%" stop-color="${glass}"/><stop offset="100%" stop-color="${leaf1}"/></linearGradient>
                    <linearGradient id="${p}_wG2" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${blue2}"/><stop offset="100%" stop-color="${glass}"/></linearGradient>
                </defs>
                <g class="aero-anim-wave">
                    <path d="M-80 210 C220 90 510 340 860 190 C1140 70 1320 140 1520 90 L1520 350 C1280 420 1050 280 760 390 C440 510 190 320 -80 420 Z" fill="url(#${p}_wG1)" stroke="${strokeHi}" stroke-width="1.5"/>
                    <path d="M-100 660 C260 510 580 780 960 610 C1210 500 1370 570 1540 520 L1540 790 C1260 860 980 720 680 830 C350 940 140 760 -100 840 Z" fill="url(#${p}_wG2)" stroke="${strokeHi}" stroke-width="1.4"/>
                </g>
                <path class="aero-anim-drift" d="M-60 470 C300 390 620 560 1020 430 C1250 355 1380 410 1520 380" fill="none" stroke="${strokeHi}" stroke-width="2" opacity="0.85"/>
                <path class="aero-anim-drift-r" d="M-60 495 C310 420 630 585 1030 455 C1260 380 1385 435 1520 405" fill="none" stroke="${blue1}" stroke-width="1.5"/>
            </svg>`;
        }
        if (id === "prisms") {
            return `<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
                <defs>
                    <linearGradient id="${p}_pG1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${glass}"/><stop offset="100%" stop-color="${blue1}"/></linearGradient>
                    <linearGradient id="${p}_pG2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${glass}"/><stop offset="100%" stop-color="${leaf1}"/></linearGradient>
                </defs>
                <g class="aero-anim-drift">
                    <rect x="-40" y="90" width="320" height="320" rx="84" transform="rotate(-14 120 250)" fill="url(#${p}_pG1)" stroke="${strokeHi}" stroke-width="1.8"/>
                    <rect x="65" y="540" width="230" height="110" rx="55" transform="rotate(18 180 595)" fill="url(#${p}_pG2)" stroke="${strokeHi}" stroke-width="1.6"/>
                </g>
                <g class="aero-anim-drift-r">
                    <rect x="1120" y="40" width="340" height="220" rx="74" transform="rotate(15 1290 150)" fill="url(#${p}_pG1)" stroke="${strokeHi}" stroke-width="1.8"/>
                    <rect x="1060" y="520" width="380" height="380" rx="96" transform="rotate(-18 1250 710)" fill="url(#${p}_pG2)" stroke="${strokeHi}" stroke-width="1.8"/>
                    <rect x="640" y="720" width="210" height="96" rx="48" transform="rotate(-9 745 768)" fill="${glass}" stroke="${strokeHi}" stroke-width="1.5"/>
                </g>
            </svg>`;
        }
        if (id === "grid") {
            return `<div class="bg-dots-layer"></div>
                <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0">
                    <path class="aero-anim-wave" d="M-80 740 Q380 540 820 680 T1520 560 L1520 940 L-80 940 Z" fill="${blue1}" stroke="${strokeHi}" stroke-width="1.5"/>
                    <path class="aero-anim-drift" d="M-80 170 Q420 290 920 120 T1520 180" fill="none" stroke="${strokeHi}" stroke-width="2"/>
                </svg>`;
        }
        return "";
    }
    function renderBackdrop() {
        const stage = document.getElementById("bg-stage");
        if (!stage) return;
        const bg = getBg();
        root.dataset.bg = bg;
        if (!isAero() || bg === "plain") { stage.innerHTML = ""; return; }
        stage.innerHTML = bgSvgFor(bg, root.dataset.theme === "dark", "main", getAccent());
    }
    function applyTheme() {
        const pref = getThemePref();
        const dark = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
        const d = getDesign();
        root.dataset.design = d === "classic" ? "classic" : "aero";
        root.dataset.accent = d === "aero-red" ? "cardinal" : "blue";
        root.dataset.theme = pref === "light" || pref === "dark" ? pref : ((inTelegram && tg.colorScheme) || (dark ? "dark" : "light"));
        renderBackdrop();
        if (inTelegram) {
            const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
            try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); tg.setBottomBarColor && tg.setBottomBarColor(bg); } catch (e) {}
        }
        if (booted) redrawCharts();
    }
    function setDesign(val) {
        const next = (val === "classic" || val === "aero-red") ? val : "aero";
        lsSet("cp_design", next);
        applyTheme();
        applyFont(getFont());
        if (booted) { buildShell(); render(true); }
    }
    function setThemePref(val) {
        const next = (val === "light" || val === "dark") ? val : "auto";
        lsSet("cp_theme", next);
        applyTheme();
    }
    function setBg(val) {
        const next = CP_BGS.some((b) => b.id === val) ? val : "waves";
        lsSet("cp_bg", next);
        renderBackdrop();
    }
    function setFont(name) {
        lsSet("cp_font", name);
        applyFont(name);
    }

    // Тактильные анимации Aero: стеклянный блик за курсором и водная рябь при клике
    document.addEventListener("pointermove", (e) => {
        if (!isAero()) return;
        const el = e.target.closest(".btn, .btn-sm.primary, .aero-btn, .aero-bal-card, .tile");
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
    document.addEventListener("pointerdown", (e) => {
        if (!isAero()) return;
        const el = e.target.closest(".btn, .btn-sm, .icon-btn, .aero-btn, .tile, .nav-btn, .bg-choice");
        if (!el || el.disabled) return;
        const r = el.getBoundingClientRect();
        const ring = document.createElement("span");
        const isDarkSurface = el.classList.contains("aero-btn-ghost") || el.classList.contains("primary") ||
            (el.classList.contains("btn") && !el.classList.contains("secondary") && !el.classList.contains("danger"));
        ring.className = "aero-ripple" + (isDarkSurface ? "" : " dark-ring");
        const size = Math.max(r.width, r.height) * 0.65;
        ring.style.width = ring.style.height = size + "px";
        ring.style.left = (e.clientX - r.left) + "px";
        ring.style.top = (e.clientY - r.top) + "px";
        el.appendChild(ring);
        setTimeout(() => ring.remove(), 580);
    });

    // Плавные бегунки: сайдбар (#nav-ind), Liquid Glass таббар (#tb-lens), сегментные переключатели (.seg-thumb)
    function positionNavIndicator() {
        const ind = document.getElementById("nav-ind");
        const list = document.getElementById("nav-list");
        if (!ind || !list || !isAero()) return;
        const act = list.querySelector(".nav-btn.active");
        if (!act) { ind.style.opacity = "0"; return; }
        ind.style.opacity = "1";
        ind.style.height = act.offsetHeight + "px";
        ind.style.transform = `translateY(${act.offsetTop}px)`;
    }
    function positionTabLens() {
        const lens = document.getElementById("tb-lens");
        const bar = document.getElementById("tabbar");
        if (!lens || !bar || !isAero()) return;
        const act = bar.querySelector("button.active");
        if (!act || !act.offsetWidth) { lens.style.opacity = "0"; return; }
        lens.style.opacity = "1";
        lens.style.width = act.offsetWidth + "px";
        lens.style.transform = `translateX(${act.offsetLeft}px)`;
    }
    function positionSegThumb(seg) {
        if (!seg || !isAero()) return;
        let thumb = seg.querySelector(".seg-thumb");
        if (!thumb) {
            thumb = document.createElement("div");
            thumb.className = "seg-thumb";
            seg.prepend(thumb);
            seg.classList.add("has-thumb");
        }
        const act = seg.querySelector("button.active");
        if (!act || !act.offsetWidth) { thumb.style.opacity = "0"; return; }
        thumb.style.opacity = "1";
        thumb.style.width = act.offsetWidth + "px";
        thumb.style.transform = `translateX(${act.offsetLeft}px)`;
    }
    function initAeroSegs(scope = document) {
        if (!isAero()) return;
        scope.querySelectorAll(".segmented").forEach(positionSegThumb);
    }

    // Плавная перекатка цифр баланса (odometer roll) при обновлении
    let lastShownBalance = null;
    function animateBalanceRoll(from, to) {
        const desk = document.getElementById("aero-bal-num");
        const mob = document.getElementById("mob-bal-num");
        if ((!desk && !mob) || from == null || to == null || from === to) return;
        const start = performance.now(), dur = 480;
        const step = (now) => {
            const t = Math.min(1, (now - start) / dur);
            const ease = 1 - Math.pow(1 - t, 3);
            const v = from + (to - from) * ease;
            const [intP, fracP] = num(v).split(",");
            if (desk) desk.innerHTML = `${intP}${fracP ? `<span class="frac">,${fracP}</span>` : ""}<span class="cur">₽</span>`;
            if (mob) mob.innerHTML = `${intP}${fracP ? `<span style="opacity:.7">,${fracP}</span>` : ""}<span class="cur">₽</span>`;
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }

    const arrowSwapHtml = () => `<span class="arrow-swap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>`;

    let heroResizeObs = null;
    let pluginFrameObs = null;
    function updateHeroCutout() {
        const hero = document.getElementById("aero-desk-hero");
        const bg = document.getElementById("aero-desk-hero-bg");
        const notch = document.getElementById("aero-desk-hero-notch");
        if (!hero || !bg || !notch) return;
        const W = hero.offsetWidth, H = hero.offsetHeight;
        if (!W || !H || window.innerWidth <= 1040) { bg.style.clipPath = ""; return; }
        const nw = notch.offsetWidth, nh = notch.offsetHeight;
        if (nw <= 0 || nh <= 0 || nw >= W - 60 || nh >= H - 24) { bg.style.clipPath = ""; return; }
        const R = 28, r = 26, f = Math.min(22, Math.max(8, (H - nh) * 0.45));
        const d = [
            `M ${R} 0`, `L ${W - R} 0`, `A ${R} ${R} 0 0 1 ${W} ${R}`,
            `L ${W} ${H - nh - f}`, `A ${f} ${f} 0 0 1 ${W - f} ${H - nh}`,
            `L ${W - nw + r} ${H - nh}`, `A ${r} ${r} 0 0 0 ${W - nw} ${H - nh + r}`,
            `L ${W - nw} ${H - f}`, `A ${f} ${f} 0 0 1 ${W - nw - f} ${H}`,
            `L ${R} ${H}`, `A ${R} ${R} 0 0 1 0 ${H - R}`,
            `L 0 ${R}`, `A ${R} ${R} 0 0 1 ${R} 0`, "Z"
        ].join(" ");
        bg.style.clipPath = `path("${d}")`;
    }

    if (inTelegram) {
        tg.ready();
        tg.expand();
        try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {}
        tg.onEvent("themeChanged", applyTheme);
    }
    applyTheme();
    applyFont(getFont());
    if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);

    // ---------- режим: мобильный / Панель ----------
    const DESKTOP_MIN = 900;
    const getMode = () => { try { return localStorage.getItem("cp_layout") || "auto"; } catch (e) { return "auto"; } };
    const layoutFor = (mode) => mode === "auto" ? (innerWidth >= DESKTOP_MIN ? "desktop" : "mobile") : mode;
    const isDesktop = () => root.dataset.layout === "desktop";
    const desktopPlatform = inTelegram && ["tdesktop", "macos", "weba", "webk", "web", "unigram"].includes(tg.platform);
    const canFullscreen = inTelegram && tg.isVersionAtLeast && tg.isVersionAtLeast("8.0") && typeof tg.requestFullscreen === "function";

    function setMode(mode) {
        try { localStorage.setItem("cp_layout", mode); } catch (e) {}
        applyLayout(true);
    }
    function applyLayout(force = false) {
        const next = layoutFor(getMode());
        if (!force && next === root.dataset.layout) return;
        root.dataset.layout = next;
        if (booted) { buildShell(); render(); }
    }
    let resizeTimer;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { applyLayout(); redrawCharts(); updateHeroCutout(); positionNavIndicator(); positionTabLens(); initAeroSegs(); }, 120);
    });

    function initData() {
        if (inTelegram) return tg.initData;
        try { return sessionStorage.getItem("cp_dev_init") || ""; } catch (e) { return ""; }
    }

    // ---------- иконки ----------
    const P = {
        dashboard: '<rect x="3" y="3" width="7.5" height="9" rx="2"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="2"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2"/><rect x="3" y="15" width="7.5" height="6" rx="2"/>',
        home: '<path d="M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/>',
        wallet: '<rect x="3" y="5.5" width="18" height="14" rx="3"/><path d="M3 10h18M15.5 15h2"/>',
        refresh: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5V8H16"/>',
        power: '<path d="M12 3v8.5"/><path d="M6.6 6.4a8 8 0 1 0 10.8 0"/>',
        trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
        chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
        coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 9.2A6 6 0 1 1 9.2 15.5"/><path d="M9 6.5v5M7.5 8h2.25a1.25 1.25 0 0 1 0 2.5H7.5"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
        tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.6" cy="7.6" r="1.4"/>',
        up: '<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5"/><path d="M5 20h14"/>',
        send: '<path d="M21 3 10.5 13.5"/><path d="M21 3 14.5 21l-4-7.5L3 9.5z"/>',
        chat: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.2 7.6L3.5 20.5l1.4-4.6A8.5 8.5 0 1 1 20.5 11.5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>',
        chevron: '<path d="m9.5 6 6 6-6 6"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
        layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
        restore: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 3.5V8H8"/><path d="M12 8v4l3 2"/>',
        pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
        smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
        sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6.3 6.3 2.1 2.1M15.6 15.6l2.1 2.1M6.3 17.7l2.1-2.1M15.6 8.4l2.1-2.1"/>',
        check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.8 2.8L16 9.5"/>',
        shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
        eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c5 0 8.8 4.4 9.8 7a12 12 0 0 1-2.9 4.1M6.5 6.6A12.6 12.6 0 0 0 2.2 12c1 2.6 4.8 7 9.8 7a9.5 9.5 0 0 0 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
        history: '<path d="M12 7v5l3 2"/><path d="M3.5 12a8.5 8.5 0 1 0 2.4-5.9L3.5 8.5"/><path d="M3.5 4v4.5H8"/>',
        trash: '<path d="M4 7h16M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
        ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
        bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
        file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/>',
        belloff: '<path d="M3 3l18 18"/><path d="M8.6 3.9A6 6 0 0 1 18 8.5c0 3 .5 5 1.2 6.4M17 17H3.5S6 15 6 8.5c0-.7.1-1.3.3-1.9"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
        external: '<path d="M14 4h6v6"/><path d="M20 4 10.5 13.5"/><path d="M18.5 14v4.5A1.5 1.5 0 0 1 17 20H5.5A1.5 1.5 0 0 1 4 18.5V7a1.5 1.5 0 0 1 1.5-1.5H10"/>',
        box: '<path d="M21 7.5 12 3 3 7.5v9L12 21l9-4.5z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/>',
        puzzle: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.25 13.5v7.5M13.5 17.25H21"/>',
        sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
        terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7.5 9.5 3 2.5-3 2.5M13 14.5h4"/>',
        lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
        upload: '<path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        close: '<path d="M6 6l12 12M18 6 6 18"/>',
        image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
        inbox: '<path d="M3 13.5 5.5 5h13l2.5 8.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13.5h5l1.5 2.5h5l1.5-2.5h5"/>',
        tg: '<path d="m21 4-3 16-6.5-5L9 18.5V14l9-8.5-11.5 7L3 11z"/>',
        monitor: '<rect x="2.5" y="4" width="19" height="12.5" rx="2.5"/><path d="M8 20.5h8M12 16.5v4"/>',
        phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M11 18.5h2"/>',
        auto: '<rect x="2.5" y="5" width="13" height="9.5" rx="2"/><path d="M6 18.5h6"/><rect x="15.5" y="9" width="6" height="11" rx="1.6"/>',
        logout: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
        maximize: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
        star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
        pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
        users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
        userx: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="m17 8 4 4M21 8l-4 4"/>',
        pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
        cardinal: '<path d="M4 20c5-1 9-4.5 10.5-10"/><path d="M14.5 10c1.5-.5 3-1.6 3.5-3.5L21 5l-3-.5C17 3 15.5 2.5 14 3c-2 .8-3 3-2.5 5"/><path d="M11.5 8 6 6.5l2.5 4.5"/><circle cx="16" cy="5.5" r=".6"/>',
    };
    // Логотип Cardinal+: птица-кардинал, вместо глаза плюс.
    const LOGO = `<svg class="logo-svg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12.5 7.2C15.3 7.6 17.2 9.4 17.6 11.4L22.6 13.7 17.3 16.3C16.2 19.4 13.5 21.4 10.4 21.4 6.6 21.4 4 18.4 4 14.6 4 12.4 4.8 10.6 6.2 9.4 6 7.6 5 5 4.4 2.6 7.6 3.8 10.6 5.4 12.5 7.2Z M12 9.1h1.5v1.45h1.45v1.5h-1.45v1.45h-1.5v-1.45h-1.45v-1.5h1.45Z"/></svg>`;
    const icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24">${P[name] || P.sparkle}</svg>`;

    // ---------- утилиты ----------
    const $ = (id) => document.getElementById(id);
    const $view = $("view");
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const haptic = (type = "light") => { try { inTelegram && tg.HapticFeedback.impactOccurred(type); } catch (e) {} };
    const notify = (type) => { try { inTelegram && tg.HapticFeedback.notificationOccurred(type); } catch (e) {} };
    const num = (v, d = 2) => Number(v || 0).toLocaleString("ru-RU", { maximumFractionDigits: d });
    const money = (v, cur = "₽") => `${num(v)} ${cur}`;
    const shortMoney = (v) => v >= 1000 ? `${num(v / 1000, 1)} тыс.` : num(v, 0);
    const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
    const rub = (sum) => (sum && sum["₽"]) || 0;

    let toastTimer;
    function toast(text, kind = "ok") {
        const el = $("toast");
        el.innerHTML = icon(kind === "ok" ? "check" : "alert") + `<span>${esc(text)}</span>`;
        el.classList.add("show");
        if (kind === "err") playUiSound("err");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
    }

    function uptime(sec) {
        const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
        if (d) return `${d} д ${h} ч`;
        if (h) return `${h} ч ${m} мин`;
        return `${Math.max(m, 1)} мин`;
    }
    const sameDay = (a, b) => a.toDateString() === b.toDateString();
    const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return y; };
    function dayLabel(d) {
        if (sameDay(d, new Date())) return "Сегодня";
        if (sameDay(d, yesterday())) return "Вчера";
        return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", weekday: "short" });
    }
    const hm = (d) => d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    function shortTime(iso) {
        if (!iso) return "";
        const d = new Date(iso);
        if (sameDay(d, new Date())) return hm(d);
        if (sameDay(d, yesterday())) return `вчера, ${hm(d)}`;
        return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
    }
    const fullDate = (iso) => iso ? new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "—";
    const dayDate = (isoDay) => new Date(isoDay + "T12:00:00");
    function greeting() {
        const h = new Date().getHours();
        return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
    }
    function deltaBadge(cur, prev, suffix = "") {
        if (!prev) return cur ? `<span class="delta up">+${money(cur)}${suffix}</span>` : `<span class="delta flat">без изменений</span>`;
        const pct = Math.round((cur - prev) / prev * 1000) / 10;
        if (pct === 0) return `<span class="delta flat">0%${suffix}</span>`;
        return `<span class="delta ${pct > 0 ? "up" : "down"}">${pct > 0 ? "+" : ""}${num(pct, 1)}%${suffix}</span>`;
    }

    const PALETTE = [["#f0354b", "#ff7a45"], ["#7b5cf0", "#b25cf0"], ["#2f7cf6", "#21b5e8"], ["#16a36a", "#4cc38a"],
        ["#e07a0b", "#f4b13e"], ["#0ea5a5", "#36c6b4"], ["#d6336c", "#f06595"], ["#5c6ac4", "#8c7ae6"]];
    /** Аватарка аккаунта с FunPay; пока грузится или если её нет — буквы ника. */
    function avatarInner(acc, letters = 1) {
        const txt = esc((acc && acc.username ? acc.username : "C").slice(0, letters).toUpperCase());
        const img = acc && acc.avatar ? `<img src="${esc(acc.avatar)}" alt="" referrerpolicy="no-referrer" decoding="async" onerror="this.remove()">` : "";
        return `<span>${txt}</span>${img}`;
    }
    document.addEventListener("click", (e) => {
        if (!e.target.closest("#my-avatar, #top-me")) return;
        const link = state.account && state.account.profile_link;
        if (link) { haptic(); openLink(link); }
    });

    function gameGradient(name) {
        let h = 7;
        for (const ch of String(name || "?")) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
        const [a, b] = PALETTE[h % PALETTE.length];
        return `linear-gradient(135deg,${a},${b})`;
    }
    function buyerAvatar(name) {
        let h = 0;
        for (const ch of String(name || "?")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const [a, b] = PALETTE[h % PALETTE.length];
        return `<div class="buyer" style="background:linear-gradient(135deg,${a},${b})">${esc((name || "?")[0].toUpperCase())}</div>`;
    }

    // Cardinal перезапускается: входная дверь отвечает 425 — ждём и повторяем, показывая плашку
    let reconnectEl = null;
    function showReconnect(on) {
        if (on && !reconnectEl) {
            reconnectEl = document.createElement("div");
            reconnectEl.className = "reconnect";
            reconnectEl.innerHTML = `<span class="spin">${icon("refresh")}</span><span>Cardinal перезапускается — приложение подключится само…</span>`;
            document.body.append(reconnectEl);
            requestAnimationFrame(() => reconnectEl && reconnectEl.classList.add("show"));
        } else if (!on && reconnectEl) {
            const el = reconnectEl;
            reconnectEl = null;
            el.classList.remove("show");
            setTimeout(() => el.remove(), 300);
        }
    }
    async function api(path, opts = {}) {
        const headers = { "Content-Type": "application/json", "X-CP": "1" };
        const init = initData();
        if (init) headers["X-Init-Data"] = init;
        const timeoutMs = Number(opts.timeout) || (opts.method === "POST" ? 45000 : 25000);
        let res, data;
        try {
            for (let attempt = 0; ; attempt++) {
                const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
                const tid = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
                try {
                    res = await fetch(path, {
                        method: opts.method || "GET",
                        headers,
                        body: opts.body ? JSON.stringify(opts.body) : undefined,
                        credentials: "same-origin",
                        signal: ctrl ? ctrl.signal : undefined,
                    });
                } finally {
                    if (tid) clearTimeout(tid);
                }
                data = {};
                try { data = await res.json(); } catch (e) {}
                if (res.status === 425 && data.restarting && attempt < 120) { showReconnect(true); await new Promise((r) => setTimeout(r, 2000)); continue; }
                break;
            }
        } catch (e) {
            showReconnect(false);
            if (e && e.name === "AbortError") {
                const err = new Error("Сервер не ответил вовремя — проверьте соединение и попробуйте ещё раз");
                err.timeout = true;
                throw err;
            }
            const offline = typeof navigator !== "undefined" && navigator.onLine === false;
            const raw = String((e && e.message) || "");
            if (offline || /failed to fetch|load failed|networkerror/i.test(raw)) {
                throw new Error(offline ? "Нет подключения к интернету" : "Нет связи с Cardinal — проверьте интернет и работу бота");
            }
            throw e;
        }
        showReconnect(false);
        if (!res.ok) {
            // без текста ошибки ответ пришёл не от Cardinal, а от туннеля Cloudflare: значит, Cardinal на компьютере не отвечает
            const err = new Error(data.error || ([502, 504, 530].includes(res.status) ? "Cardinal не отвечает — проверьте, что он запущен на компьютере, и обновите страницу" : `Ошибка ${res.status}`));
            err.status = res.status;
            if (res.status === 401 && !init && booted) showLogin();
            throw err;
        }
        return data;
    }
    // Доступно страницам плагинов (iframe) через plugin-sdk.js
    window.CardinalPlus = {
        api, initData, toast, haptic, confirm: (text) => confirmDialog(text),
        layout: () => root.dataset.layout || "mobile",
        openChat: (id, name) => openChatFromPlugin(id, name),
    };

    const sk = (h, mb = 10, r) => `<div class="skeleton" style="height:${h}px;margin-bottom:${mb}px${r ? `;border-radius:${r}px` : ""}"></div>`;
    const errorBox = (e) => (e.status === 401 || e.status === 403)
        ? `<div class="empty"><div class="e">${icon("lock")}</div><div class="h">Нет доступа</div>${esc(e.message)}</div>`
        : `<div class="error-box">${icon("alert")}<div>${esc(e.message)}</div></div>`;
    const emptyBox = (ic, title, text) => `<div class="empty"><div class="e">${icon(ic)}</div><div class="h">${esc(title)}</div>${text}</div>`;
    // Заголовок страницы: [заголовок ... кнопки] в первой строке, подпись — на всю ширину под ними
    // Замечания по плагину (одинаковые команды с другим плагином, ошибки в боте)
    const warnBadge = (p) => p.warnings && p.warnings.length ? `<span class="badge warn plain" title="${esc(p.warnings.join(" "))}">${icon("alert")}Внимание</span>` : "";
    // Автор вида @ник — ссылка на его Telegram (например, магазин @sqeyeshopbot)
    const credLink = (c) => /^@[A-Za-z0-9_]{4,32}$/.test(String(c || "").trim())
        ? `<a class="cred" data-stop data-tg="https://t.me/${esc(String(c).trim().slice(1))}">${esc(String(c).trim())}</a>` : esc(c);
    // Плагин из магазина без подходящей лицензии
    const licBadge = (p) => p.license && !p.license.ok ? `<span class="badge refunded plain" title="${esc(p.license.text)}">${icon("lock")}нет лицензии</span>` : "";
    const bindTgLinks = (root) => root.querySelectorAll("[data-tg]").forEach((el) => el.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation(); haptic(); openTgLink(el.dataset.tg);
    }));
    // Новая версия плагина записана, но заработает после перезапуска Cardinal
    const pendBadge = (p) => p.pending_update ? `<span class="badge warn plain" title="Новая версия заработает после перезапуска Cardinal">${icon("refresh")}v${esc(p.pending_update.version)}</span>` : "";
    const warnBox = (p) => p.warnings && p.warnings.length ? `<div class="warn-box">${icon("alert")}<div>${p.warnings.map((w) => `<p>${esc(w)}</p>`).join("")}</div></div>` : "";
    const pageHead = (title, sub = "", right = "") => `<div class="page-head"><h1>${esc(title)}</h1>${right ? `<div class="ph-right">${right}</div>` : ""}${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
    const sectionHead = (title, link = "") => `<div class="section-head"><h3>${esc(title)}</h3>${link}</div>`;
    const sw = (attrs, checked) => `<label class="switch"><input type="checkbox" ${attrs} ${checked ? "checked" : ""}><span class="slider"></span></label>`;
    const openLink = (url) => { if (inTelegram) tg.openLink(url); else window.open(url, "_blank", "noopener"); };

    // ---------- состояние ----------
    const state = { account: null, uptime: 0, paid: 0, version: "", lastDash: null };
    let currentTab = "home";
    let lotsSel = null;   // «Лоты», режим выбора: Set id выбранных лотов (null — режим выключен)
    let stack = [];
    let renderId = 0;

    // ---------- каркас ----------
    const TABS = [["home", "Главная", "Дашборд", "home", "dashboard"], ["orders", "Заказы", "Заказы", "box", "box"],
        ["chats", "Чаты", "Чаты", "chat", "chat"], ["reviews", "Отзывы", "Отзывы", "star", "star"], ["lots", "Лоты", "Лоты", "tag", "tag"], ["stock", "Склад", "Склад", "inbox", "inbox"],
        ["stats", "Статистика", "Статистика", "chart", "chart"], ["buyers", "Покупатели", "Покупатели", "users", "users"],
        ["plugins", "Плагины", "Плагины", "puzzle", "puzzle"], ["settings", "Настройки", "Настройки", "sliders", "sliders"]];
    const PANEL_ONLY_TABS = ["stock", "stats", "reviews", "buyers"];  // на телефоне их нет в нижнем меню

    function buildShell() {
        $("tabbar").innerHTML = `<div class="tb-lens" id="tb-lens"></div>` + TABS.filter(([id]) => !PANEL_ONLY_TABS.includes(id)).map(([id, label, , ic]) =>
            `<button data-tab="${id}" class="${id === currentTab ? "active" : ""}">${icon(ic)}<span>${label}</span>${id === "chats" ? `<span class="tb-cnt${chatState.unread ? " show" : ""}" id="tb-chats">${chatState.unread || ""}</span>` : ""}</button>`).join("");
        requestAnimationFrame(positionTabLens);

        if (!isDesktop()) { $("sidebar").innerHTML = ""; $("topbar").innerHTML = ""; return; }

        const acc = state.account || {};
        $("sidebar").innerHTML = `
            <div class="brand"><div class="mark">${LOGO}</div><span class="txt">Cardinal<span class="plus">+</span></span></div>
            <div class="nav-list" id="nav-list">
                <div class="nav-ind" id="nav-ind"></div>
                ${TABS.map(([id, , label, , ic]) => `<button class="nav-btn ${id === currentTab ? "active" : ""}" data-tab="${id}">${icon(ic)}<span class="lbl">${label}</span>${id === "orders" && !isAero() ? `<span class="cnt" id="nav-paid">${state.paid || ""}</span>` : ""}${id === "chats" ? `<span class="cnt brand" id="nav-chats">${chatState.unread || ""}</span>` : ""}${id === "stock" ? `<span class="cnt" id="nav-stock"></span>` : ""}</button>`).join("")}
            </div>
            <div class="spacer"></div>
            <button type="button" class="side-card clickable" id="side-doc" title="Открыть диагностику системы (System Doctor)"><div class="t"><span class="pulse"></span>Cardinal работает</div><span id="side-up">${state.uptime ? `${uptime(state.uptime)} · v${esc(state.version)}` : "Загрузка…"}</span></button>
            <button class="nav-btn" id="nav-logs">${icon("file")}<span class="lbl">Живые логи</span></button>
            ${inTelegram ? `<button class="nav-btn" id="nav-browser">${icon("monitor")}<span class="lbl">Открыть в браузере</span></button>` : ""}
            <button class="nav-btn" id="nav-mobile">${icon("phone")}<span class="lbl">Мобильный вид</span></button>
            ${!inTelegram ? `<button class="nav-btn" id="nav-logout">${icon("logout")}<span class="lbl">Выйти</span></button>` : ""}`;
        requestAnimationFrame(positionNavIndicator);

        $("topbar").innerHTML = `
            <label class="search top-search">${icon("search")}<input id="top-q" type="search" placeholder="Поиск заказов или Ctrl+K для быстрого перехода…" autocomplete="off" value="${esc(ordersQuery)}"><button type="button" class="kbd-hint" id="top-cmdk" title="Быстрый поиск по всему приложению (Ctrl+K)">Ctrl K</button></label>
            <div class="grow"></div>
            <button type="button" class="afk-pill ${state.afk && state.afk.active ? "on" : ""}" id="top-afk" title="Режим «Отошёл / Отпуск»">${icon("pause")}<span id="top-afk-txt">${afkPillText()}</span></button>
            <button type="button" class="icon-btn rem-top-btn" id="top-rem" title="Напоминания по чатам и заказам">${icon("clock")}<span class="rem-dot" id="top-rem-cnt" hidden></span></button>
            <span class="online"><span class="pulse"></span>Онлайн</span>
            <button class="icon-btn" id="top-refresh" title="Обновить">${icon("refresh")}</button>
            <button class="me" id="top-me" title="${esc(acc.username || "")} — профиль на FunPay">${avatarInner(acc, 2)}</button>`;

        $("top-q").addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            ordersQuery = e.target.value;
            if (currentTab === "orders" && !stack.length) render(); else setTab("orders");
        });
        const cmdBtn = $("top-cmdk");
        if (cmdBtn) cmdBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openCommandPalette(); });
        const afkBtn = $("top-afk");
        if (afkBtn) afkBtn.addEventListener("click", () => { haptic("light"); openAfkSheet(); });
        const remBtn = $("top-rem");
        if (remBtn) remBtn.addEventListener("click", () => { haptic("light"); openRemindersListSheet(); });
        updateRemindersBadge();
        $("top-refresh").addEventListener("click", () => render(true));
        updateStockBadge();
        const sdoc = $("side-doc");
        if (sdoc) sdoc.addEventListener("click", () => { haptic("light"); openDoctorSheet(); });
        const nlogs = $("nav-logs");
        if (nlogs) nlogs.addEventListener("click", () => { haptic("light"); push({ type: "logs" }); });
        $("nav-mobile").addEventListener("click", () => setMode("mobile"));
        const nb = $("nav-browser");
        if (nb) nb.addEventListener("click", openInBrowser);
        const nl = $("nav-logout");
        if (nl) nl.addEventListener("click", logout);
    }

    function updateChrome() {
        const paid = $("nav-paid");
        if (paid) paid.textContent = state.paid || "";
        const up = $("side-up");
        if (up && state.uptime) up.textContent = `${uptime(state.uptime)} · v${state.version}`;
        const me = document.querySelector(".topbar .me");
        if (me && state.account) me.innerHTML = avatarInner(state.account, 2);
        syncAfkPill();
        updateRemindersBadge();
    }

    document.addEventListener("click", (e) => {
        const b = e.target.closest("[data-tab]");
        if (!b || !b.closest("#tabbar, #sidebar")) return;
        haptic("light");
        if (b.dataset.tab === currentTab && !stack.length) return;
        setTab(b.dataset.tab);
    });

    function setTab(tab) {
        if (tab !== currentTab) lotsSel = null;   // ушли с «Лотов» — режим выбора выключаем
        currentTab = tab;
        stack = [];
        document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
        requestAnimationFrame(() => { positionNavIndicator(); positionTabLens(); });
        updateBackButton();
        render();
    }
    function push(screen) { stack.push(screen); updateBackButton(); render(); }
    function back() {
        if (closeSheet()) return;
        stack.pop(); updateBackButton(); render();
    }
    function updateBackButton() {
        if (!inTelegram) return;
        if (stack.length || sheetOpen) tg.BackButton.show(); else tg.BackButton.hide();
    }
    if (inTelegram) tg.BackButton.onClick(back);

    // Тихая перерисовка (данные обновились сами): без заглушек, без анимации, на том же месте прокрутки
    let quiet = null;   // {id, y, first}
    function paint(html) {
        if (quiet && quiet.id === renderId) {
            const first = quiet.first;
            quiet.first = false;
            if (first && html.includes('class="skeleton')) return;        // заглушку не показываем — старый экран остаётся
            if (html.includes('class="error-box"')) { quiet = null; return; }   // не вышло обновить — оставляем, что было
            const y = quiet.y;
            quiet = null;
            $view.style.minHeight = $view.offsetHeight + "px";   // пока меняется содержимое, страница не «схлопывается»
            $view.innerHTML = html;
            const keep = () => window.scrollTo({ top: y, left: 0, behavior: "instant" });
            keep();
            requestAnimationFrame(() => { keep(); $view.style.minHeight = ""; initAeroSegs($view); requestAnimationFrame(keep); });
            return;
        }
        $view.innerHTML = html;
        $view.classList.remove("screen-in");
        void $view.offsetWidth;
        $view.classList.add("screen-in");
        requestAnimationFrame(() => initAeroSegs($view));
    }

    function render(refresh = false, soft = false) {
        const id = ++renderId;
        stopChatTimers();
        if (lotsSyncTimer) { clearTimeout(lotsSyncTimer); lotsSyncTimer = null; }
        if (lotsRaiseTimer) { clearInterval(lotsRaiseTimer); lotsRaiseTimer = null; }
        if (heroResizeObs) { heroResizeObs.disconnect(); heroResizeObs = null; }
        if (pluginFrameObs) { pluginFrameObs.disconnect(); pluginFrameObs = null; }
        document.body.classList.remove("chat-open", "lots-select");
        charts.length = 0;
        removeAzIndex();
        if (!refresh && !soft) window.scrollTo(0, 0);
        const screen = stack.length ? stack[stack.length - 1] : { type: currentTab };
        const renderers = { home: renderHome, orders: renderOrders, chats: renderChats, chat: renderChat, lots: renderLots, plugins: renderPlugins, settings: renderSettings, plugin: renderPlugin, blacklist: renderBlacklist, stock: renderStock, stockfile: renderStockFile, stats: renderStats, reviews: renderReviews, buyers: renderBuyers, schedule: renderSchedule, audit: renderAudit, logs: renderLogs };
        renderers[screen.type](screen, () => id === renderId, refresh);
    }

    async function openInBrowser() {
        haptic();
        try {
            const r = await api("/api/login-link", { method: "POST" });
            openLink(r.url);
            toast("Ссылка для входа открыта в браузере");
        } catch (e) { toast(e.message, "err"); }
    }
    async function logout() {
        try { await api("/api/logout", { method: "POST" }); } catch (e) {}
        showLogin();
    }
    function goFullscreen() {
        haptic();
        try { localStorage.setItem("cp_layout", "auto"); } catch (e) {}
        try { tg.requestFullscreen(); } catch (e) { toast("Обновите Telegram, чтобы развернуть приложение", "err"); }
    }

    // ---------- bottom sheet (телефон) ----------
    let sheetOpen = false;
    function openSheet(html) {
        closeSheet(true);
        const bd = document.createElement("div");
        bd.className = "sheet-backdrop";
        const sh = document.createElement("div");
        sh.className = "sheet";
        sh.innerHTML = `<div class="grab"></div>${html}`;
        document.body.append(bd, sh);
        requestAnimationFrame(() => { bd.classList.add("show"); sh.classList.add("show"); });
        bd.addEventListener("click", () => closeSheet());
        sheetOpen = true;
        updateBackButton();
        return sh;
    }
    function closeSheet(instant = false) {
        const sh = document.querySelector(".sheet"), bd = document.querySelector(".sheet-backdrop");
        if (!sh) return false;
        sheetOpen = false;
        if (instant) { sh.remove(); bd && bd.remove(); }
        else {
            sh.classList.remove("show"); bd && bd.classList.remove("show");
            setTimeout(() => { sh.remove(); bd && bd.remove(); }, 300);
        }
        updateBackButton();
        return true;
    }

    // ---------- график ----------
    const charts = [];
    function registerChart(el, chart) {
        chart.el = el;
        for (let i = charts.length - 1; i >= 0; i--) {
            if (charts[i].el === el || (charts[i].el && !charts[i].el.isConnected)) charts.splice(i, 1);
        }
        charts.push(chart);
    }
    function redrawCharts() {
        for (let i = charts.length - 1; i >= 0; i--) {
            if (charts[i].el && !charts[i].el.isConnected) charts.splice(i, 1);
        }
        charts.forEach((c) => c.draw());
    }

    function niceMax(v) {
        if (v <= 0) return 1000;
        const p = Math.pow(10, Math.floor(Math.log10(v)));
        for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
        return 10 * p;
    }

    /** Плавный график выручки за 7 дней. opts: {height, compact, selected, onSelect} */
    function createChart(el, week, opts) {
        const chart = {
            selected: opts.selected ?? week.length - 1,
            draw() {
                const W = Math.max(260, el.clientWidth || 600), H = opts.height;
                const compact = !!opts.compact;
                const padL = compact ? 14 : 52, padR = compact ? 14 : 18, padT = 30, padB = 28;
                const vals = week.map((d) => rub(d.sum));
                const max = niceMax(Math.max(...vals) * 1.12);
                const iw = W - padL - padR, ih = H - padT - padB;
                const n = vals.length;
                const xs = vals.map((_, i) => padL + (n === 1 ? iw / 2 : i * iw / (n - 1)));
                const ys = vals.map((v) => padT + (1 - v / max) * ih);
                const bottom = padT + ih;
                const clampY = (y) => Math.min(bottom, Math.max(padT - 6, y));
                let d = `M${xs[0]},${ys[0]}`;
                for (let i = 0; i < n - 1; i++) {
                    const x0 = xs[i - 1] ?? xs[i], y0 = ys[i - 1] ?? ys[i], x3 = xs[i + 2] ?? xs[i + 1], y3 = ys[i + 2] ?? ys[i + 1];
                    const c1x = xs[i] + (xs[i + 1] - x0) / 6, c1y = clampY(ys[i] + (ys[i + 1] - y0) / 6);
                    const c2x = xs[i + 1] - (x3 - xs[i]) / 6, c2y = clampY(ys[i + 1] - (y3 - ys[i]) / 6);
                    d += ` C${c1x},${c1y} ${c2x},${c2y} ${xs[i + 1]},${ys[i + 1]}`;
                }
                const area = `${d} L${xs[n - 1]},${bottom} L${xs[0]},${bottom} Z`;
                const step = n > 1 ? iw / (n - 1) : iw;
                const colW = Math.min(64, Math.max(30, step * 0.62));
                const sel = this.selected;
                const avg = vals.reduce((a, b) => a + b, 0) / (n || 1);
                const gid = `g${Math.random().toString(36).slice(2, 8)}`;
                const todayIso = new Date().toISOString().slice(0, 10);

                let grid = "";
                if (!compact) {
                    for (let k = 0; k <= 4; k++) {
                        const y = padT + ih * (1 - k / 4);
                        grid += `<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/>`;
                        grid += `<text class="axis-t" x="${padL - 10}" y="${y + 4}" text-anchor="end">${k ? shortMoney(max * k / 4) : "0"}</text>`;
                    }
                    if (avg > 0) {
                        const ay = padT + (1 - avg / max) * ih;
                        grid += `<line class="avg-l" x1="${padL}" x2="${W - padR}" y1="${ay}" y2="${ay}"/>`;
                        grid += `<text class="axis-t" x="${W - padR}" y="${ay - 6}" text-anchor="end">Среднее ${money(Math.round(avg))}</text>`;
                    }
                } else {
                    grid += `<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${bottom}" y2="${bottom}"/>`;
                }

                const xLabels = week.map((w, i) => {
                    const dt = dayDate(w.date);
                    const isToday = w.date === todayIso;
                    const txt = compact ? (isToday ? "Сег" : dt.toLocaleDateString("ru-RU", { weekday: "short" }).replace(".", ""))
                        : dt.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
                    return `<text class="axis-t" x="${xs[i]}" y="${H - 6}" text-anchor="middle" style="${i === sel ? "fill:var(--text);font-weight:700" : ""}">${txt}</text>`;
                }).join("");

                const labels = vals.map((v, i) => (!compact || i === sel)
                    ? `<text class="val-t ${i === sel ? "sel" : ""}" x="${xs[i]}" y="${ys[i] - 12}" text-anchor="middle">${num(v, 0)}</text>` : "").join("");
                const dots = vals.map((v, i) => `<circle class="dot ${i === sel ? "sel" : ""}" cx="${xs[i]}" cy="${ys[i]}" r="${i === sel ? 6 : 4}"/>`).join("");
                const hits = vals.map((_, i) => `<rect class="hit" data-i="${i}" x="${xs[i] - step / 2}" y="0" width="${step}" height="${H}"/>`).join("");

                el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}">
                    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" style="stop-color:var(--brand);stop-opacity:.28"/>
                        <stop offset="100%" style="stop-color:var(--brand);stop-opacity:0"/></linearGradient></defs>
                    <rect class="col-hl" x="${xs[sel] - colW / 2}" y="${padT - 26}" width="${colW}" height="${bottom - padT + 26}" rx="12"/>
                    ${grid}
                    <path d="${area}" fill="url(#${gid})"/>
                    <path class="line" d="${d}"/>
                    ${dots}${labels}${xLabels}${hits}
                </svg>`;
                el.querySelectorAll(".hit").forEach((r) => r.addEventListener("click", () => {
                    const i = +r.dataset.i;
                    if (i === this.selected) return;
                    haptic("light");
                    this.selected = i;
                    this.draw();
                    opts.onSelect && opts.onSelect(i);
                }));
            },
        };
        registerChart(el, chart);
        chart.draw();
        return chart;
    }

    function weekStats(week) {
        const sums = week.map((d) => rub(d.sum));
        const total = sums.reduce((a, b) => a + b, 0);
        const count = week.reduce((a, d) => a + d.count, 0);
        let best = 0;
        sums.forEach((v, i) => { if (v > sums[best]) best = i; });
        return { sums, total, count, avg: total / (week.length || 1), best };
    }

    // ---------- заказы: общие ----------
    const STATUS = { paid: "Оплачен", closed: "Закрыт", refunded: "Возврат", partially_refunded: "Частичный возврат", unpaid: "Не оплачен" };
    const statusBadge = (s) => `<span class="badge ${esc(s)}">${STATUS[s] || esc(s)}</span>`;

    // ---------- Индикатор надёжности покупателя ----------
    function computeBuyerTrust(src) {
        if (!src) return null;
        if (src.trust && src.trust.level && src.trust.blacklisted === !!src.blacklisted) return src.trust;
        const closed = Number(src.closed ?? Math.max(0, (src.orders || src.count || 0) - (src.refunds || 0)));
        const refunds = Number(src.refunds || 0);
        const rev = src.reviews || null;
        const badRev = Number(src.bad_reviews ?? (rev ? rev.bad : 0) ?? 0);
        const revCount = Number(src.reviews_count ?? (rev ? rev.count : 0) ?? 0);
        const avgStars = src.avg_stars ?? (rev && rev.avg ? Math.round(rev.avg * 10) / 10 : null);
        const blacklisted = !!src.blacklisted;
        const reasons = [];
        if (blacklisted) reasons.push("В чёрном списке");
        if (closed) reasons.push(`Успешных заказов: ${closed}`);
        else reasons.push("Нет закрытых заказов");
        if (refunds) reasons.push(`Возвратов: ${refunds}`);
        if (badRev) reasons.push(`Плохих отзывов: ${badRev}`);
        else if (revCount && avgStars != null) reasons.push(`Отзывы: ★ ${avgStars} (${revCount})`);
        let level = "new", label = "Новый покупатель", score = 2;
        if (blacklisted) { level = "danger"; label = "В чёрном списке"; score = 1; }
        else if (refunds >= 2 || (refunds >= 1 && closed === 0) || badRev >= 2) { level = "danger"; label = "Высокий риск"; score = 1; }
        else if (refunds === 1 || badRev === 1) { level = "warn"; label = "Есть нюансы"; score = 2; }
        else if (closed >= 5) { level = "vip"; label = "Надёжный · VIP"; score = 4; }
        else if (closed >= 2) { level = "good"; label = "Проверенный"; score = 4; }
        else if (closed === 1) { level = "ok"; label = "1 успешный заказ"; score = 3; }
        return { level, label, score, closed, refunds, bad_reviews: badRev, avg_stars: avgStars, reviews_count: revCount, blacklisted, reasons };
    }
    const TRUST_META = {
        vip: { ic: "star", short: "VIP" },
        good: { ic: "shield", short: "Проверенный" },
        ok: { ic: "check", short: "1 заказ" },
        new: { ic: "sparkle", short: "Новый" },
        warn: { ic: "alert", short: "Нюансы" },
        danger: { ic: "ban", short: "Риск" },
    };
    function trustPillHtml(t, showAll = false) {
        if (!t || !t.level) return "";
        if (!showAll && (t.level === "ok" || t.level === "new")) return "";
        const m = TRUST_META[t.level] || TRUST_META.new;
        const txt = t.blacklisted ? "В ЧС" : (showAll ? t.label : m.short);
        const tip = (t.reasons || []).join(" · ");
        return `<span class="trust-pill lvl-${esc(t.level)}" title="${esc(tip)}">${icon(m.ic)}<span>${esc(txt)}</span></span>`;
    }
    function trustCardHtml(t) {
        if (!t || !t.level) return "";
        const m = TRUST_META[t.level] || TRUST_META.new;
        const score = Math.max(1, Math.min(4, Number(t.score || 2)));
        const bars = [1, 2, 3, 4].map((i) => `<i class="${i <= score ? "on" : ""}"></i>`).join("");
        const chips = (t.reasons || []).map((r) => `<span class="tc-chip">${esc(r)}</span>`).join("");
        return `<div class="trust-card lvl-${esc(t.level)}">
            <div class="tc-top">
                <span class="tc-ic">${icon(m.ic)}</span>
                <div class="tc-h"><div class="tc-t">${esc(t.label)}</div><div class="tc-sub">Надёжность по истории магазина</div></div>
                <div class="tc-meter" aria-label="Уровень ${score} из 4">${bars}</div>
            </div>
            ${chips ? `<div class="tc-chips">${chips}</div>` : ""}
        </div>`;
    }

    const orderRow = (o) => `
        <button class="item clickable" data-order="${esc(o.id)}">
            ${buyerAvatar(o.buyer)}
            <div class="body">
                <div class="t"><span class="txt">${esc(o.description || o.subcategory || "Заказ")}</span></div>
                <div class="s">${esc(o.buyer)} ${trustPillHtml(o.trust)} · ${esc(shortTime(o.date))}</div>
            </div>
            <div class="right"><div class="price tnum">${money(o.price, o.currency)}</div>${statusBadge(o.status)}</div>
        </button>`;
    const orderTable = (items, selId) => `
        <div class="table-wrap"><table class="table">
            <thead><tr><th>Заказ</th><th>Покупатель</th><th>Дата</th><th>Статус</th><th class="num">Сумма</th></tr></thead>
            <tbody>${items.map((o) => `
                <tr data-order="${esc(o.id)}" class="${o.id === selId ? "sel" : ""}">
                    <td><div class="desc">${esc(o.description || o.subcategory || "Заказ")}</div><div class="id">#${esc(o.id)}</div></td>
                    <td><div class="who">${buyerAvatar(o.buyer)}<span>${esc(o.buyer)}</span>${trustPillHtml(o.trust)}</div></td>
                    <td class="muted">${esc(shortTime(o.date))}</td>
                    <td>${statusBadge(o.status)}</td>
                    <td class="num price tnum">${money(o.price, o.currency)}${isAero() ? `<span class="row-chev">${icon("chevron")}</span>` : ""}</td>
                </tr>`).join("")}</tbody>
        </table></div>`;
    const banLabel = (o) => o.blacklisted ? `${icon("check")}Убрать из чёрного списка` : `${icon("userx")}В чёрный список`;
    const orderActions = (o) => `
        <button class="btn" data-act="order">${icon("external")}Открыть заказ на FunPay</button>
        <button class="btn secondary" data-act="chat">${icon("chat")}Чат с покупателем</button>
        <button class="btn secondary" data-act="remind">${icon("clock")}Напомнить по заказу</button>
        <button class="btn secondary" data-act="ban" style="color:${o.blacklisted ? "var(--text)" : "var(--red)"}">${banLabel(o)}</button>`;
    function bindOrderActions(scope, o, onBanChange) {
        scope.querySelector('[data-act="order"]').onclick = () => openLink(`https://funpay.com/orders/${o.id}/`);
        scope.querySelector('[data-act="chat"]').onclick = () => openLink(`https://funpay.com/chat/?node=${encodeURIComponent(o.chat_id)}`);
        const rem = scope.querySelector('[data-act="remind"]');
        if (rem) rem.onclick = () => openReminderSheet({
            kind: "order",
            orderId: o.id,
            chatId: o.chat_id,
            chatName: o.buyer,
            title: `Заказ #${o.id} · ${o.buyer}`,
            defaultNote: `Проверить заказ #${o.id} (${o.buyer})`,
        });
        const ban = scope.querySelector('[data-act="ban"]');
        ban.onclick = async () => {
            const adding = !o.blacklisted;
            const ok = await confirmDialog(adding
                ? `Добавить ${o.buyer} в чёрный список? К нему применятся ограничения из Настроек → Чёрный список.`
                : `Убрать ${o.buyer} из чёрного списка?`);
            if (!ok) return;
            ban.disabled = true;
            try {
                await blacklistChange(adding ? "add" : "remove", o.buyer);
                o.blacklisted = adding;
                ban.innerHTML = banLabel(o);
                ban.style.color = adding ? "var(--text)" : "var(--red)";
                onBanChange && onBanChange(o.buyer, adding);
            } catch (e) { toast(e.message, "err"); notify("error"); }
            finally { ban.disabled = false; }
        };
    }
    function orderDetailHtml(o) {
        const trust = computeBuyerTrust(o);
        return `
            <div class="head">
                ${buyerAvatar(o.buyer)}
                <div style="flex:1;min-width:0"><div class="title tnum">${money(o.price, o.currency)}</div><div class="sub">Заказ #${esc(o.id)}</div></div>
                ${statusBadge(o.status)}
            </div>
            ${trustCardHtml(trust)}
            <div class="descr">${esc(o.description || "Без описания")}</div>
            <div class="kv-row"><span class="k">Покупатель</span><span class="v">${esc(o.buyer)}</span></div>
            <div class="kv-row"><span class="k">Категория</span><span class="v">${esc(o.subcategory || "—")}</span></div>
            <div class="kv-row"><span class="k">Количество</span><span class="v">${esc(o.amount ?? "—")}</span></div>
            <div class="kv-row"><span class="k">Дата</span><span class="v">${esc(fullDate(o.date))}</span></div>
            <div style="margin-top:14px">${orderActions(o)}</div>`;
    }
    function showOrderSheet(o, onBanChange) {
        haptic();
        const sh = openSheet(`<div class="detail">${orderDetailHtml(o)}</div>`);
        bindOrderActions(sh, o, onBanChange);
    }

    async function toggleModule(t, key) {
        const next = !t.classList.contains("on");
        haptic("medium");
        t.disabled = true;
        const set = (v) => { t.classList.toggle("on", v); const s = t.querySelector(".s"); if (s) s.textContent = v ? "Включено" : "Выключено"; const i = t.querySelector("input"); if (i) i.checked = v; };
        set(next);
        try {
            const r = await api("/api/settings", { method: "POST", body: { section: "FunPay", option: key, value: next } });
            set(r.value);
        } catch (e) { set(!next); toast(e.message, "err"); notify("error"); }
        finally { t.disabled = false; }
    }

    // ---------- Главная ----------
    async function loadDashboard(alive) {
        const d = await api("/api/dashboard");
        if (!alive()) return null;
        state.account = d.account;
        state.uptime = d.uptime;
        state.paid = d.orders.paid;
        if (d.stock) { state.stock = d.stock; updateStockBadge(); }
        state.lastDash = new Date();
        try { const me = await api("/api/me"); state.version = me.version; state.keepAlive = !!me.keep_alive; if (me.afk) state.afk = me.afk; } catch (e) {}
        updateChrome();
        return d;
    }

    function renderHome(screen, alive, refresh) {
        return isDesktop() ? homeDesktop(alive, refresh) : homeMobile(alive);
    }

    async function homeMobile(alive) {
        paint(sk(48, 18, 15) + sk(178, 10, 22) + `<div class="grid">${sk(104, 0)}${sk(104, 0)}${sk(104, 0)}${sk(104, 0)}</div>` + "<br>" + sk(190));
        let d;
        try { d = await loadDashboard(alive); } catch (e) { if (alive()) paint(errorBox(e)); return; }
        if (!d) return;

        const acc = d.account || {};
        const b = d.balance;
        const week = d.orders.week || [];
        const ws = weekStats(week);
        const [intPart, fracPart] = b ? num(b.rub).split(",") : ["0"];
        const extra = b ? [b.usd ? `$${num(b.usd)}` : "", b.eur ? `€${num(b.eur)}` : ""].filter(Boolean) : [];
        const todayRub = rub(d.orders.today.sum);
        const recent = d.orders.recent || [];

        const tile = (key, label, ic) => `
            <button class="tile ${d.modules[key] ? "on" : ""}" data-mod="${key}">
                <div class="ic">${icon(ic)}</div>
                <div><div class="t">${label}</div><div class="s">${d.modules[key] ? "Включено" : "Выключено"}</div></div>
            </button>`;
        const chartCap = (i) => {
            const day = week[i];
            if (!day) return "";
            const lbl = i === week.length - 1 ? "Сегодня" : dayDate(day.date).toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "short" });
            return `<div class="big tnum">${money(rub(day.sum))}</div><div class="cap">${esc(lbl)}<br>${day.count} ${plural(day.count, "заказ", "заказа", "заказов")}</div>`;
        };

        const aero = isAero();
        const rev = d.reviews || {};
        const todayAvg = d.orders.today.count ? Math.round(todayRub / d.orders.today.count) : 0;
        const heroMobileHtml = `
            <div class="hero">
                ${aero ? `<div class="aero-hero-art"><div class="aero-glass-plane" style="width:260px;height:200px;right:-60px;top:-90px"></div></div>` : ""}
                <div class="top">
                    <div class="label">${icon("wallet")}Баланс</div>
                    ${b ? `<button class="glass refresh" id="refresh-balance" aria-label="Обновить баланс">${icon("refresh")}</button>` : ""}
                </div>
                <div class="amount tnum" id="mob-bal-num">${b ? `${intPart}${fracPart ? `<span style="opacity:.7">,${fracPart}</span>` : ""}<span class="cur">₽</span>` : "—"}</div>
                <div class="foot">
                    ${b ? `<span class="glass"><span class="k">К выводу</span>${money(b.rub_available)}</span>` : `<span class="glass">Баланс ещё загружается</span>`}
                    ${extra.map((x) => `<span class="glass">${x}</span>`).join("")}
                </div>
            </div>`;
        const gridMobileHtml = aero ? `
            <div class="grid">
                <div class="stat"><div class="l" style="margin:0">Выручка сегодня</div><div class="v tnum">${money(todayRub)}</div><div class="l">${d.orders.today.profit ? `прибыль ${money(d.orders.today.profit.profit)}` : `${d.orders.today.count} ${plural(d.orders.today.count, "продажа", "продажи", "продаж")}`}</div></div>
                <div class="stat"><div class="l" style="margin:0">Продажи</div><div class="v tnum">${d.orders.today.count}</div><div class="l">${todayAvg ? `чек ${money(todayAvg)}` : "сегодня"}</div></div>
                <button class="stat" data-push="reviews" style="text-align:left"><div class="l" style="margin:0">Отзывы</div><div class="v tnum">${rev.total ? `★ ${num(rev.avg, 1)}` : "—"}</div><div class="l" style="color:${rev.no_reply ? "var(--brand)" : "var(--muted)"}">${rev.no_reply ? `Без ответа: ${rev.no_reply}` : (rev.total ? `${rev.total} ${plural(rev.total, "отзыв", "отзыва", "отзывов")}` : "Пока нет")}</div></button>
                <button class="stat" data-go="lots" style="text-align:left"><div class="l" style="margin:0">Активные лоты</div><div class="v tnum">${d.lots.active ?? "—"} <small>/ ${d.lots.total ?? "—"}</small></div><div class="l">Управление лотами</div></button>
            </div>` : `
            <div class="grid">
                <div class="stat"><div class="ic tint-brand">${icon("trend")}</div><div><div class="v tnum">${d.orders.today.count}</div><div class="l">${plural(d.orders.today.count, "Продажа", "Продажи", "Продаж")} сегодня</div></div></div>
                <div class="stat"><div class="ic tint-green">${icon("coins")}</div><div><div class="v tnum">${money(todayRub)}</div><div class="l">Выручка сегодня${d.orders.today.profit ? ` · прибыль ${money(d.orders.today.profit.profit)}` : ""}</div></div></div>
                <div class="stat"><div class="ic tint-amber">${icon("clock")}</div><div><div class="v tnum">${d.orders.paid}</div><div class="l">Ждут выполнения</div></div></div>
                <div class="stat"><div class="ic tint-blue">${icon("tag")}</div><div><div class="v tnum">${d.lots.active ?? "—"} <small>/ ${d.lots.total ?? "—"}</small></div><div class="l">Активных лотов</div></div></div>
            </div>`;

        paint(`
            <div class="profile">
                <button class="avatar" id="my-avatar" aria-label="Профиль на FunPay">${avatarInner(acc, 1)}</button>
                <div class="who">
                    <div class="name">${esc(acc.username || "Аккаунт")}</div>
                    <div class="pill-status"><span class="pulse"></span>Работает ${uptime(d.uptime)}</div>
                </div>
                ${desktopPlatform && canFullscreen ? `<button class="icon-btn" id="fullscreen" aria-label="Развернуть">${icon("maximize")}</button>` : ""}
                <button class="icon-btn" id="reload-home" aria-label="Обновить">${icon("refresh")}</button>
            </div>

            ${guardBanner(d.guard)}${healthBanner(d.health)}${updBanner(d.plus_update)}
            ${heroMobileHtml}
            ${gridMobileHtml}
            ${d.orders.error ? `<div class="note">Не удалось загрузить заказы: ${esc(d.orders.error)}</div>` : ""}
            <div style="margin-top:14px">${planBoxHtml(d.plan)}</div>

            ${sectionHead("Продажи за неделю", `<span class="cap" style="color:var(--muted);font-size:13px">${money(ws.total)}</span>`)}
            <div class="chart-card">
                <div class="chart-head" id="m-cap">${chartCap(week.length - 1)}</div>
                <div class="chart" id="m-chart"></div>
            </div>

            ${sectionHead("Автоматизация")}
            <div class="tiles">
                ${tile("autoRaise", "Автоподнятие", "up")}
                ${tile("autoDelivery", "Автовыдача", "send")}
                ${tile("autoResponse", "Автоответ", "chat")}
            </div>

            ${sectionHead("Последние заказы", recent.length ? `<button class="link" data-go="orders">Все${icon("chevron")}</button>` : "")}
            ${recent.length ? `<div class="list">${recent.map(orderRow).join("")}</div>` : emptyBox("inbox", "Заказов пока нет", "Новые продажи появятся здесь")}

            ${sectionHead("Ещё")}
            <div class="list">
                <button class="item clickable" data-push="reviews">
                    <div class="ic tint-amber">${icon("star")}</div>
                    <div class="body"><div class="t">Отзывы</div><div class="s">${d.reviews && d.reviews.total ? `★ ${num(d.reviews.avg, 1)} · ${d.reviews.total} ${plural(d.reviews.total, "отзыв", "отзыва", "отзывов")}${d.reviews.no_reply ? ` · без ответа ${d.reviews.no_reply}` : ""}` : "Ответы на отзывы, плохие оценки"}</div></div>
                    <div class="chev">${icon("chevron")}</div>
                </button>
                <button class="item clickable" data-go="plugins">
                    <div class="ic tint-violet">${icon("puzzle")}</div>
                    <div class="body"><div class="t">Плагины</div><div class="s">Включено ${d.plugins.enabled} из ${d.plugins.total}</div></div>
                    <div class="chev">${icon("chevron")}</div>
                </button>
                <button class="item clickable" id="to-desktop">
                    <div class="ic tint-blue">${icon("monitor")}</div>
                    <div class="body"><div class="t">Панель управления</div><div class="s">${inTelegram ? "Открыть в браузере или переключить вид" : "Переключить вид"}</div></div>
                    <div class="chev">${icon("chevron")}</div>
                </button>
            </div>`);

        if (week.length) createChart($("m-chart"), week, { height: 150, compact: true, onSelect: (i) => { $("m-cap").innerHTML = chartCap(i); } });
        $view.querySelectorAll("[data-mod]").forEach((t) => t.addEventListener("click", () => toggleModule(t, t.dataset.mod)));
        $view.querySelectorAll("[data-go]").forEach((el) => el.addEventListener("click", () => { haptic(); setTab(el.dataset.go); }));
        $view.querySelectorAll("[data-order]").forEach((el) => el.addEventListener("click", () => showOrderSheet(recent.find((o) => o.id === el.dataset.order))));
        $("reload-home").addEventListener("click", () => { haptic(); render(); });
        if ($("upd-banner")) $("upd-banner").addEventListener("click", updateSheet);
        bindHealth();
        $("to-desktop").addEventListener("click", () => { haptic(); setTab("settings"); });
        $view.querySelectorAll("[data-push]").forEach((el) => el.addEventListener("click", () => { haptic(); push({ type: el.dataset.push }); }));
        bindPlan(alive, d.plan);
        const fs = $("fullscreen");
        if (fs) fs.addEventListener("click", goFullscreen);
        bindBalanceRefresh(alive);
        if (b && b.rub != null) {
            if (aero && lastShownBalance != null && lastShownBalance !== b.rub) animateBalanceRoll(lastShownBalance, b.rub);
            lastShownBalance = b.rub;
        }
    }

    function bindBalanceRefresh(alive) {
        const rb = $("refresh-balance");
        if (!rb) return;
        rb.addEventListener("click", async () => {
            haptic(); rb.classList.add("spin"); rb.disabled = true;
            try { await api("/api/balance/refresh", { method: "POST" }); toast("Баланс обновлён"); notify("success"); if (alive()) render(true); }
            catch (e) { toast(e.message, "err"); rb.classList.remove("spin"); rb.disabled = false; }
        });
    }

    async function homeDesktop(alive) {
        paint(sk(70, 18, 12) + sk(70, 14) + `<div class="kpis">${sk(112, 0)}${sk(112, 0)}${sk(112, 0)}${sk(112, 0)}</div>` +
            `<div class="row2">${sk(400, 0)}${sk(400, 0)}</div>`);
        let d;
        try { d = await loadDashboard(alive); } catch (e) { if (alive()) paint(errorBox(e)); return; }
        if (!d) return;

        const acc = d.account || {};
        const b = d.balance;
        const week = d.orders.week || [];
        const ws = weekStats(week);
        const todayRub = rub(d.orders.today.sum);
        const yRub = week.length > 1 ? rub(week[week.length - 2].sum) : 0;
        const recent = d.orders.recent || [];
        const now = new Date();
        const dateStr = now.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
        const lotsPct = d.lots.total ? Math.round((d.lots.active || 0) / d.lots.total * 100) : 0;

        const automation = [["autoRaise", "Автоподнятие", "up", "brand"], ["autoDelivery", "Автовыдача", "send", "green"], ["autoResponse", "Автоответчик", "chat", "blue"]];
        const allOn = automation.every(([k]) => d.modules[k]);

        const dayPanel = (i) => {
            const day = week[i];
            if (!day) return "";
            const v = rub(day.sum);
            const prev = i > 0 ? rub(week[i - 1].sum) : 0;
            const share = ws.total ? Math.round(v / ws.total * 100) : 0;
            const prevName = i > 0 ? dayDate(week[i - 1].date).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "") : "";
            return `
                <div class="label-sm">Выбранный день</div>
                <div class="day">${esc(dayDate(day.date).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }))}</div>
                <div class="hero-sm">
                    <div class="k">Выручка за день</div>
                    <div class="v tnum">${money(v)}</div>
                    ${i > 0 ? deltaBadge(v, prev, ` к ${prevName}`) : ""}
                </div>
                <div class="kv-row"><span class="k">Продаж</span><span class="v tnum">${day.count}</span></div>
                <div class="kv-row"><span class="k">Средний чек</span><span class="v tnum">${day.count ? money(Math.round(v / day.count)) : "—"}</span></div>
                <div class="share">
                    <div class="top"><span>Доля выручки недели</span><b>${share}%</b></div>
                    <div class="track"><i style="width:${share}%"></i></div>
                </div>
                <div class="hint">Нажмите на день на графике, чтобы увидеть подробности.</div>`;
        };

        const aero = isAero();
        const rev = d.reviews || {};
        const todayAvg = d.orders.today.count ? Math.round(todayRub / d.orders.today.count) : 0;
        const [balInt, balFrac] = b ? num(b.rub).split(",") : ["—"];

        const topDesktopHtml = aero ? `
            ${guardBanner(d.guard)}${healthBanner(d.health)}${updBanner(d.plus_update)}
            <section class="aero-hero" id="aero-desk-hero">
                <div class="aero-hero-bg" id="aero-desk-hero-bg">
                    <div class="aero-hero-art">
                        <div class="aero-glass-plane"></div>
                        <div class="aero-glass-plane-2"></div>
                        <svg viewBox="0 0 1200 320" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;opacity:.45">
                            <defs><linearGradient id="aeroCloudMist" x1="0" y1="1" x2="0.4" y2="0"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/><stop offset="48%" stop-color="#DCEBFF" stop-opacity="0.18"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient></defs>
                            <path d="M0 320 L0 250 Q160 205 310 235 T640 212 T980 245 L1200 215 L1200 320 Z" fill="url(#aeroCloudMist)"/>
                        </svg>
                    </div>
                </div>
                <div class="aero-hero-grid">
                    <div class="aero-hero-left">
                        <div class="aero-hero-eyebrow">
                            <span class="aero-hero-dot"></span>
                            <span>${esc(dateStr[0].toUpperCase() + dateStr.slice(1))}</span>
                            <span style="opacity:.5">·</span>
                            <span>${allOn ? "Автоматизация активна" : "Часть автоматизации выключена"}</span>
                        </div>
                        <h1>${greeting()}, ${esc(acc.username || "продавец")}</h1>
                        <div class="aero-hero-sub">${d.waiting ? `${d.waiting} ${plural(d.waiting, "покупатель ждёт", "покупателя ждут", "покупателей ждут")} ответа в чате · ` : ""}Аптайм ${uptime(d.uptime)} · плагины ${d.plugins.enabled} из ${d.plugins.total}.</div>
                        <div class="aero-hero-acts">
                            <button class="aero-btn aero-btn-white" data-go="chats">
                                <span>Открыть чаты</span>
                                ${d.waiting ? `<span class="cnt-pill">${d.waiting}</span>` : ""}
                                ${arrowSwapHtml()}
                            </button>
                            <button class="aero-btn aero-btn-ghost" data-go="lots">
                                <span>Лоты и цены</span>
                                ${arrowSwapHtml()}
                            </button>
                            <button class="aero-btn aero-btn-ghost" id="reload-home" title="Обновить данные">
                                ${icon("refresh")}
                                <span>${hm(state.lastDash)}</span>
                            </button>
                        </div>
                    </div>
                    <div class="aero-hero-notch" id="aero-desk-hero-notch">
                        <div class="aero-bal-card">
                            <div class="aero-bal-top">
                                <span>Баланс FunPay</span>
                                ${b ? `<button class="icon-btn" id="refresh-balance" style="width:30px;height:30px" title="Обновить баланс">${icon("refresh")}</button>` : ""}
                            </div>
                            <div class="aero-bal-num tnum" id="aero-bal-num">${b ? `${balInt}${balFrac ? `<span class="frac">,${balFrac}</span>` : ""}<span class="cur">₽</span>` : "—"}</div>
                            <div class="aero-bal-pills">
                                ${b ? `<span class="aero-bal-pill green">К выводу ${money(b.rub_available)}</span>` : `<span class="aero-bal-pill">Загружается…</span>`}
                                ${b && b.usd ? `<span class="aero-bal-pill">$${num(b.usd)}</span>` : ""}
                                ${b && b.eur ? `<span class="aero-bal-pill">€${num(b.eur)}</span>` : ""}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <div class="kpis">
                <div class="kpi aero-kpi">
                    <div class="h"><span>Выручка сегодня</span></div>
                    <div class="v tnum">${money(todayRub)}</div>
                    <div class="f">${deltaBadge(todayRub, yRub, " к вчера")}${d.orders.today.profit ? `<span class="muted" title="Чистая прибыль: выручка минус себестоимость">прибыль ${money(d.orders.today.profit.profit)}</span>` : ""}</div>
                </div>
                <div class="kpi aero-kpi">
                    <div class="h"><span>Продажи сегодня</span></div>
                    <div class="v tnum">${d.orders.today.count}</div>
                    <div class="f">${todayAvg ? `Средний чек <b style="color:var(--text)">${money(todayAvg)}</b>` : "Сегодня без продаж"}</div>
                </div>
                <div class="kpi aero-kpi">
                    <div class="h"><span>Отзывы</span>${rev.total ? `<span style="color:var(--amber);font-weight:700">★ ${num(rev.avg, 1)}</span>` : ""}</div>
                    <div class="v tnum">${rev.total ?? 0}</div>
                    <div class="f"><button class="btn-sm" data-go="reviews" style="padding:4px 11px;font-size:12px"><span>${rev.no_reply ? `Без ответа: ${rev.no_reply}` : "Открыть отзывы"}</span>${arrowSwapHtml()}</button></div>
                </div>
                <div class="kpi aero-kpi">
                    <div class="h"><span>Активные лоты</span><span class="tnum" style="color:var(--text-2);font-weight:650">${lotsPct}%</span></div>
                    <div class="v tnum">${d.lots.active ?? "—"} <small>/ ${d.lots.total ?? "—"}</small></div>
                    <div class="f"><div class="bar-t"><i style="width:${lotsPct}%"></i></div></div>
                </div>
            </div>` : `
            <div class="d-head">
                <div>
                    <div class="date">${esc(dateStr[0].toUpperCase() + dateStr.slice(1))}</div>
                    <h1>${greeting()}, ${esc(acc.username || "продавец")}</h1>
                    <div class="sub">Сегодня ${d.orders.today.count} ${plural(d.orders.today.count, "продажа", "продажи", "продаж")} на ${money(todayRub)}</div>
                </div>
                <div class="upd"><span class="pulse"></span>Обновлено в ${hm(state.lastDash)}<button class="icon-btn" id="reload-home" title="Обновить">${icon("refresh")}</button></div>
            </div>

            ${guardBanner(d.guard)}${healthBanner(d.health)}${updBanner(d.plus_update)}
            <div class="banner">
                <div class="ring">${icon("shield")}</div>
                <div class="grow">
                    <div class="t">${allOn ? "Cardinal работает, автоматизация включена" : "Cardinal работает"}</div>
                    <div class="s">Аптайм ${uptime(d.uptime)} · плагинов включено ${d.plugins.enabled} из ${d.plugins.total}${allOn ? "" : " · часть автоматизации выключена"}${d.waiting ? ` · <a class="link-btn" data-go="chats">ждут ответа: ${d.waiting}</a>` : ""}</div>
                </div>
                <button class="btn-sm" data-go="settings">Настройки${icon("chevron")}</button>
            </div>

            <div class="kpis">
                <div class="kpi">
                    <div class="h"><div class="ic tint-brand">${icon("trend")}</div>Сегодня</div>
                    <div class="v tnum">${money(todayRub)}</div>
                    <div class="f">${d.orders.today.count} ${plural(d.orders.today.count, "продажа", "продажи", "продаж")} ${deltaBadge(todayRub, yRub, " к вчера")}${d.orders.today.profit ? `<span class="muted" title="Чистая прибыль: выручка минус себестоимость">прибыль ${money(d.orders.today.profit.profit)}</span>` : ""}</div>
                </div>
                <div class="kpi">
                    <div class="h"><div class="ic tint-green">${icon("wallet")}</div>Баланс${b ? `<button class="btn-sm" id="refresh-balance" style="margin-left:auto;padding:5px 7px" title="Обновить баланс">${icon("refresh")}</button>` : ""}</div>
                    <div class="v tnum">${b ? money(b.rub) : "—"}</div>
                    <div class="f">${b ? `К выводу ${money(b.rub_available)}${b.usd ? ` · $${num(b.usd)}` : ""}${b.eur ? ` · €${num(b.eur)}` : ""}` : "Ещё загружается"}</div>
                </div>
                <div class="kpi">
                    <div class="h"><div class="ic tint-amber">${icon("clock")}</div>Ждут выполнения</div>
                    <div class="v tnum">${d.orders.paid}</div>
                    <div class="f">${d.orders.paid ? `<button class="btn-sm" data-go="orders" style="padding:4px 9px;font-size:12.5px">Открыть заказы</button>` : "Все заказы выполнены"}</div>
                </div>
                <div class="kpi">
                    <div class="h"><div class="ic tint-blue">${icon("tag")}</div>Активные лоты</div>
                    <div class="v tnum">${d.lots.active ?? "—"} <small>из ${d.lots.total ?? "—"}</small></div>
                    <div class="f"><div class="bar-t"><i style="width:${lotsPct}%"></i></div>${lotsPct}%<button class="btn-sm" data-go="lots" style="padding:4px 9px;font-size:12.5px">Управлять</button></div>
                </div>
            </div>`;

        paint(`
            ${topDesktopHtml}
            ${d.orders.error ? `<div class="error-box" style="margin-bottom:14px">${icon("alert")}<div>Не удалось загрузить заказы: ${esc(d.orders.error)}</div></div>` : ""}
            ${planBoxHtml(d.plan)}

            <div class="row2">
                <div class="panel">
                    <div class="panel-h">
                        <div class="ic tint-brand">${icon("chart")}</div>
                        <div class="grow"><div class="t">Выручка за 7 дней</div><div class="s">${week.length ? `${esc(dayDate(week[0].date).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }))} — ${esc(dayDate(week[week.length - 1].date).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }))} · без возвратов` : ""}</div></div>
                    </div>
                    <div class="sum-tabs">
                        <div class="sum-tab main"><div class="k">Выручка</div><div class="v tnum">${money(ws.total)}</div></div>
                        <div class="sum-tab"><div class="k">Заказов</div><div class="v tnum">${ws.count}</div></div>
                        <div class="sum-tab"><div class="k">В среднем в день</div><div class="v tnum">${money(Math.round(ws.avg))}</div></div>
                        <div class="sum-tab"><div class="k">Лучший день</div><div class="v tnum">${week.length ? `${esc(dayDate(week[ws.best].date).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", ""))} <small>${money(ws.sums[ws.best])}</small>` : "—"}</div></div>
                    </div>
                    <div class="chart" id="d-chart"></div>
                </div>
                <div class="panel day-panel" id="day-panel">${dayPanel(week.length - 1)}</div>
            </div>

            <div class="row2">
                <div class="panel">
                    <div class="panel-h">
                        <div class="ic tint-amber">${icon("box")}</div>
                        <div class="grow"><div class="t">Последние заказы</div><div class="s">Нажмите на заказ, чтобы открыть подробности</div></div>
                        <button class="btn-sm" data-go="orders">Все заказы${icon("chevron")}</button>
                    </div>
                    ${recent.length ? orderTable(recent) : emptyBox("inbox", "Заказов пока нет", "Новые продажи появятся здесь")}
                </div>
                <div class="panel">
                    <div class="panel-h">
                        <div class="ic tint-violet">${icon("sparkle")}</div>
                        <div class="grow"><div class="t">Автоматизация</div><div class="s">Применяется сразу</div></div>
                    </div>
                    ${automation.map(([k, label, ic, tint]) => `
                        <div class="item tile-row ${d.modules[k] ? "on" : ""}" data-mod="${k}" style="padding:10px 2px;min-height:52px">
                            <div class="ic tint-${tint}">${icon(ic)}</div>
                            <div class="body"><div class="t">${label}</div><div class="s">${d.modules[k] ? "Включено" : "Выключено"}</div></div>
                            ${sw(`data-modsw="${k}"`, d.modules[k])}
                        </div>`).join("")}
                    <button class="item clickable" data-go="plugins" style="padding:10px 2px;min-height:52px">
                        <div class="ic tint-gray">${icon("puzzle")}</div>
                        <div class="body"><div class="t">Плагины</div><div class="s">Включено ${d.plugins.enabled} из ${d.plugins.total}</div></div>
                        <div class="chev">${icon("chevron")}</div>
                    </button>
                </div>
            </div>`);

        if (week.length) createChart($("d-chart"), week, { height: 260, onSelect: (i) => { $("day-panel").innerHTML = dayPanel(i); } });
        if (aero) {
            if (heroResizeObs) { heroResizeObs.disconnect(); heroResizeObs = null; }
            requestAnimationFrame(updateHeroCutout);
            const heroEl = $("aero-desk-hero");
            if (heroEl && typeof ResizeObserver !== "undefined") {
                heroResizeObs = new ResizeObserver(updateHeroCutout);
                heroResizeObs.observe(heroEl);
            }
            if (b && b.rub != null) {
                if (lastShownBalance != null && lastShownBalance !== b.rub) animateBalanceRoll(lastShownBalance, b.rub);
                lastShownBalance = b.rub;
            }
        }
        $view.querySelectorAll("[data-modsw]").forEach((inp) => inp.addEventListener("change", (e) => {
            e.preventDefault();
            inp.checked = !inp.checked;  // переключит toggleModule
            toggleModule(inp.closest("[data-mod]"), inp.dataset.modsw);
        }));
        $view.querySelectorAll("[data-go]").forEach((el) => el.addEventListener("click", () => setTab(el.dataset.go)));
        $view.querySelectorAll("tr[data-order]").forEach((el) => el.addEventListener("click", () => {
            selectedOrderId = el.dataset.order;
            setTab("orders");
        }));
        $("reload-home").addEventListener("click", () => render(true));
        if ($("upd-banner")) $("upd-banner").addEventListener("click", updateSheet);
        bindHealth();
        bindBalanceRefresh(alive);
        bindPlan(alive, d.plan);
    }

    // ---------- Заказы ----------
    let ordersFilter = "";
    let ordersQuery = "";
    let ordersPeriod = "";       // "", "today", "7", "30", "custom"
    let ordersFrom = "";
    let ordersTo = "";
    let ordersCat = "";
    let ordersMin = "";
    let ordersMax = "";
    let ordersSort = "new";      // "new", "old", "price_desc", "price_asc"
    let ordersPanelOpen = false;
    let selectedOrderId = null;
    const ORD_PS = [20, 50, 100];
    let ordersPage = 1, ordersPs = lsPageSize("cp_ps_orders", ORD_PS, 20);

    function ordersActiveFilterCount() {
        let n = 0;
        if (ordersPeriod) n++;
        if (ordersCat) n++;
        if (ordersMin !== "") n++;
        if (ordersMax !== "") n++;
        if (ordersSort !== "new") n++;
        return n;
    }

    function exportOrdersCsv(items) {
        if (!items.length) return toast("Нет заказов для выгрузки", "err");
        const st = { paid: "Оплачен", closed: "Закрыт", refunded: "Возврат", partially_refunded: "Частичный возврат" };
        const rows = [["Дата", "Номер", "Товар", "Покупатель", "Кол-во", "Сумма", "Валюта", "Статус", "Категория"]];
        for (const o of items) {
            rows.push([
                o.date ? o.date.replace("T", " ").slice(0, 16) : "",
                o.id || "",
                o.description || "",
                o.buyer || "",
                o.amount || 1,
                String(o.price ?? 0).replace(".", ","),
                o.currency || "₽",
                st[o.status] || o.status || "",
                o.subcategory || "",
            ]);
        }
        const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        a.download = `cardinal-orders-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        toast(`Выгружено в CSV: ${num(items.length, 0)} ${plural(items.length, "заказ", "заказа", "заказов")}`);
    }

    async function renderOrders(_, alive, refresh = false) {
        const desk = isDesktop();
        paint(pageHead("Заказы") + sk(44, 12, 14) + sk(desk ? 520 : 64 * 6, 10));
        let d;
        try { d = await api(`/api/orders${refresh ? "?refresh=1" : ""}`); }
        catch (e) { if (alive()) paint(pageHead("Заказы") + errorBox(e)); return; }
        if (!alive()) return;

        const all = d.orders;
        const counts = d.counts || {};
        state.paid = counts.paid || 0;
        updateChrome();

        const cats = [...new Set(all.map((o) => o.subcategory).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
        if (ordersCat && !cats.includes(ordersCat)) ordersCat = "";

        const chips = [["", "Все"], ["paid", "Ждут"], ["closed", "Закрытые"], ["refunded", "Возвраты"]];
        const chipsHtml = `<div class="chips">${chips.map(([v, l]) => `<button class="chip ${v === ordersFilter ? "active" : ""}" data-f="${v}">${l}<span class="n">${counts[v] || 0}</span></button>`).join("")}</div>`;
        const searchHtml = `<label class="search">${icon("search")}<input id="q" type="search" placeholder="Поиск по товару, нику, номеру или категории" value="${esc(ordersQuery)}" autocomplete="off"></label>`;
        const sub = `${all.length} ${plural(all.length, "заказ", "заказа", "заказов")} за последнее время`;
        const fc = ordersActiveFilterCount();
        const headBtns = `<div style="display:flex;gap:8px;align-items:center">
            <button class="btn-sm" id="ord-csv" title="Выгрузить выбранные заказы в CSV для Excel">${icon("upload")}<span>CSV</span></button>
            <button class="icon-btn" id="reload" aria-label="Обновить">${icon("refresh")}</button></div>`;
        const filterToggleBtn = `<button class="btn-sm ord-ftog ${ordersPanelOpen || fc ? "on" : ""}" id="ord-ftog">${icon("sliders")}<span>Фильтры</span><span class="n" id="ord-fc" ${fc ? "" : "hidden"}>${fc}</span></button>`;

        const panelHtml = `<div class="lots-panel ord-panel" id="ord-panel" ${ordersPanelOpen ? "" : "hidden"}>
            <div class="lf-grid">
                <div class="lf-field"><label for="of-period">Период</label>
                    <select id="of-period">
                        <option value="" ${ordersPeriod === "" ? "selected" : ""}>За всё время</option>
                        <option value="today" ${ordersPeriod === "today" ? "selected" : ""}>Сегодня</option>
                        <option value="7" ${ordersPeriod === "7" ? "selected" : ""}>Последние 7 дней</option>
                        <option value="30" ${ordersPeriod === "30" ? "selected" : ""}>Последние 30 дней</option>
                        <option value="custom" ${ordersPeriod === "custom" ? "selected" : ""}>Выбрать даты…</option>
                    </select></div>
                <div class="lf-field"><label for="of-cat">Категория</label>
                    <select id="of-cat"><option value="">Все категории (${cats.length})</option>
                        ${cats.map((c) => `<option value="${esc(c)}" ${ordersCat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
                    </select></div>
                <div class="lf-field"><label>Сумма</label>
                    <div class="lf-range">
                        <input id="of-pmin" type="number" inputmode="decimal" min="0" placeholder="От" value="${esc(ordersMin)}">
                        <span>—</span>
                        <input id="of-pmax" type="number" inputmode="decimal" min="0" placeholder="До" value="${esc(ordersMax)}">
                    </div></div>
                <div class="lf-field"><label for="of-sort">Сортировка</label>
                    <select id="of-sort">
                        <option value="new" ${ordersSort === "new" ? "selected" : ""}>Сначала новые</option>
                        <option value="old" ${ordersSort === "old" ? "selected" : ""}>Сначала старые</option>
                        <option value="price_desc" ${ordersSort === "price_desc" ? "selected" : ""}>Сначала дорогие</option>
                        <option value="price_asc" ${ordersSort === "price_asc" ? "selected" : ""}>Сначала дешёвые</option>
                    </select></div>
            </div>
            <div class="lf-grid ord-dates" id="of-dates" ${ordersPeriod === "custom" ? "" : "hidden"} style="margin-top:10px">
                <div class="lf-field"><label for="of-from">Дата с</label><input id="of-from" type="date" value="${esc(ordersFrom)}"></div>
                <div class="lf-field"><label for="of-to">Дата по</label><input id="of-to" type="date" value="${esc(ordersTo)}"></div>
            </div>
        </div>`;

        const controlsHtml = desk
            ? `<div class="toolbar ord-toolbar">${searchHtml}${chipsHtml}${filterToggleBtn}</div>${panelHtml}<div class="lots-tags" id="ord-tags"></div><div class="ord-sum" id="ord-sum"></div>`
            : `${searchHtml}<div class="ord-m-bar">${chipsHtml}${filterToggleBtn}</div>${panelHtml}<div class="lots-tags" id="ord-tags"></div><div class="ord-sum" id="ord-sum"></div>`;

        if (desk) {
            paint(`${pageHead("Заказы", sub, headBtns)}${controlsHtml}
                <div class="orders-layout">
                    <div class="panel" id="orders-list" style="padding:12px 8px 6px"></div>
                    <div class="panel detail sticky" id="order-detail"></div>
                </div>`);
        } else {
            paint(`${pageHead("Заказы", sub, headBtns)}${controlsHtml}<div id="orders-list"></div>`);
        }

        const listEl = $("orders-list");
        const orderTime = (o) => (o.date ? Date.parse(o.date) || 0 : 0);
        const filtered = () => {
            const q = ordersQuery.trim().toLowerCase();
            const nowMs = Date.now();
            const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
            const minV = ordersMin !== "" ? Number(ordersMin) : null;
            const maxV = ordersMax !== "" ? Number(ordersMax) : null;
            const fromMs = ordersPeriod === "custom" && ordersFrom ? Date.parse(ordersFrom + "T00:00:00") : null;
            const toMs = ordersPeriod === "custom" && ordersTo ? Date.parse(ordersTo + "T23:59:59.999") : null;

            const out = all.filter((o) => {
                if (ordersFilter && o.status !== ordersFilter) return false;
                if (ordersCat && (o.subcategory || "") !== ordersCat) return false;
                const pr = Number(o.price || 0);
                if (minV !== null && !Number.isNaN(minV) && pr < minV) return false;
                if (maxV !== null && !Number.isNaN(maxV) && pr > maxV) return false;
                if (ordersPeriod) {
                    const t = orderTime(o);
                    if (!t) return false;
                    if (ordersPeriod === "today" && t < startToday.getTime()) return false;
                    if (ordersPeriod === "7" && t < nowMs - 7 * 86400000) return false;
                    if (ordersPeriod === "30" && t < nowMs - 30 * 86400000) return false;
                    if (fromMs && t < fromMs) return false;
                    if (toMs && t > toMs) return false;
                }
                if (q && ![o.description, o.buyer, o.id, o.subcategory].some((x) => String(x || "").toLowerCase().includes(q))) return false;
                return true;
            });
            if (ordersSort === "old") out.sort((a, b) => orderTime(a) - orderTime(b));
            else if (ordersSort === "price_desc") out.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
            else if (ordersSort === "price_asc") out.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
            else out.sort((a, b) => orderTime(b) - orderTime(a));
            return out;
        };

        const renderTags = (items) => {
            const box = $("ord-tags");
            const badge = $("ord-fc");
            const btn = $("ord-ftog");
            const c = ordersActiveFilterCount();
            if (badge) { badge.textContent = c; badge.hidden = !c; }
            if (btn) btn.classList.toggle("on", ordersPanelOpen || c > 0);
            if (!box) return;
            const tags = [];
            const pNames = { today: "Сегодня", "7": "7 дней", "30": "30 дней", custom: `${ordersFrom || "…"} — ${ordersTo || "…"}` };
            if (ordersPeriod) tags.push(["period", `Период: ${pNames[ordersPeriod] || ordersPeriod}`]);
            if (ordersCat) tags.push(["cat", `Категория: ${ordersCat}`]);
            if (ordersMin !== "" || ordersMax !== "") tags.push(["price", `Сумма: ${ordersMin || "0"} – ${ordersMax || "∞"}`]);
            if (ordersSort !== "new") {
                const sNames = { old: "Сначала старые", price_desc: "Дороже", price_asc: "Дешевле" };
                tags.push(["sort", sNames[ordersSort]]);
            }
            const hasAny = tags.length || ordersFilter || ordersQuery.trim();
            if (!hasAny) { box.innerHTML = ""; return; }
            box.innerHTML = `<span class="lt-count">Найдено: <b>${items.length}</b> из ${all.length}</span>`
                + tags.map(([k, l]) => `<button type="button" class="lt-tag" data-orm="${k}">${esc(l)}<span>×</span></button>`).join("")
                + `<button type="button" class="lt-reset" id="ord-reset">Сбросить</button>`;
            box.querySelectorAll("[data-orm]").forEach((b) => b.addEventListener("click", () => {
                const k = b.dataset.orm;
                if (k === "period") { ordersPeriod = ""; ordersFrom = ""; ordersTo = ""; $("of-period").value = ""; $("of-dates").hidden = true; }
                if (k === "cat") { ordersCat = ""; $("of-cat").value = ""; }
                if (k === "price") { ordersMin = ""; ordersMax = ""; $("of-pmin").value = ""; $("of-pmax").value = ""; }
                if (k === "sort") { ordersSort = "new"; $("of-sort").value = "new"; }
                draw();
            }));
            const rst = $("ord-reset");
            if (rst) rst.addEventListener("click", () => {
                ordersFilter = ""; ordersQuery = ""; ordersPeriod = ""; ordersFrom = ""; ordersTo = "";
                ordersCat = ""; ordersMin = ""; ordersMax = ""; ordersSort = "new";
                $("q").value = ""; $("of-period").value = ""; $("of-dates").hidden = true;
                $("of-cat").value = ""; $("of-pmin").value = ""; $("of-pmax").value = ""; $("of-sort").value = "new";
                $view.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("active", x.dataset.f === ""));
                draw();
            });
        };

        const renderSummary = (items) => {
            const box = $("ord-sum");
            if (!box) return;
            if (!items.length) { box.innerHTML = ""; return; }
            const valid = items.filter((o) => o.status !== "refunded" && o.status !== "partially_refunded");
            const rev = {};
            for (const o of valid) {
                const cur = o.currency || "₽";
                rev[cur] = (rev[cur] || 0) + Number(o.price || 0);
            }
            const currencies = Object.entries(rev).sort((a, b) => b[1] - a[1]);
            const mainCur = currencies.length ? currencies[0][0] : "₽";
            const mainSum = currencies.length ? currencies[0][1] : 0;
            const mainCnt = valid.filter((o) => (o.currency || "₽") === mainCur).length;
            const avg = mainCnt ? mainSum / mainCnt : 0;
            const paidCnt = items.filter((o) => o.status === "paid").length;
            const refCnt = items.length - valid.length;
            const refPct = items.length ? Math.round((refCnt / items.length) * 100) : 0;
            const revHtml = currencies.length
                ? currencies.map(([cur, v], i) => i ? `<small>+ ${money(v, cur)}</small>` : money(v, cur)).join(" ")
                : money(0, "₽");
            box.innerHTML = `
                <div class="ord-s-tile"><div class="k">Выбрано заказов</div><div class="v tnum">${num(items.length, 0)}</div><div class="s">${paidCnt ? `ждут: ${paidCnt}` : "активных нет"}</div></div>
                <div class="ord-s-tile main"><div class="k">Выручка</div><div class="v tnum">${revHtml}</div><div class="s">без учёта возвратов</div></div>
                <div class="ord-s-tile"><div class="k">Средний чек</div><div class="v tnum">${money(avg, mainCur)}</div><div class="s">по ${mainCnt} ${plural(mainCnt, "заказу", "заказам", "заказам")}</div></div>
                <div class="ord-s-tile"><div class="k">Возвраты</div><div class="v tnum ${refCnt ? "red-t" : ""}">${num(refCnt, 0)}</div><div class="s">${refPct}% от выборки</div></div>`;
        };

        const showDetail = (o) => {
            const el = $("order-detail");
            if (!el) return;
            if (!o) { el.innerHTML = emptyBox("box", "Заказ не выбран", "Выберите заказ в списке"); return; }
            el.innerHTML = orderDetailHtml(o);
            bindOrderActions(el, o, onBan);
        };
        const onBan = (buyer, flag) => { all.forEach((x) => { if (x.buyer === buyer) x.blacklisted = flag; }); draw(); };
        let lastFiltered = [];
        const draw = () => {
            const items = filtered();
            lastFiltered = items;
            renderTags(items);
            renderSummary(items);
            const csvBtn = $("ord-csv");
            if (csvBtn) csvBtn.disabled = !items.length;
            const q = ordersQuery.trim();
            if (!items.length) {
                listEl.innerHTML = emptyBox("inbox", q || ordersActiveFilterCount() ? "Ничего не нашлось" : "Здесь пусто", q || ordersActiveFilterCount() ? "Попробуйте изменить или сбросить фильтры" : "Заказов с таким статусом нет");
                showDetail(null);
                return;
            }
            if (desk) {
                const pg = paginate(items, ordersPage, ordersPs); ordersPage = pg.page;
                if (!pg.slice.find((o) => o.id === selectedOrderId)) selectedOrderId = pg.slice[0].id;
                listEl.innerHTML = orderTable(pg.slice, selectedOrderId) + pagerHtml("ord", pg, ordersPs, ORD_PS);
                listEl.querySelectorAll("tr[data-order]").forEach((tr) => tr.addEventListener("click", () => {
                    selectedOrderId = tr.dataset.order;
                    listEl.querySelectorAll("tr.sel").forEach((x) => x.classList.remove("sel"));
                    tr.classList.add("sel");
                    showDetail(all.find((o) => o.id === selectedOrderId));
                }));
                bindPager(listEl, "ord", (p) => { ordersPage = p; draw(); }, (s) => { ordersPs = s; ordersPage = 1; lsSet("cp_ps_orders", String(s)); draw(); }, listEl);
                showDetail(all.find((o) => o.id === selectedOrderId));
                return;
            }
            const pg = paginate(items, ordersPage, ordersPs); ordersPage = pg.page;
            const groups = [];
            for (const o of pg.slice) {
                const label = o.date ? dayLabel(new Date(o.date)) : "Без даты";
                const g = groups[groups.length - 1];
                if (g && g.label === label) g.items.push(o); else groups.push({ label, items: [o] });
            }
            listEl.innerHTML = groups.map((g) => `<div class="day-label">${esc(g.label)}</div><div class="list">${g.items.map(orderRow).join("")}</div>`).join("") + pagerHtml("ord", pg, ordersPs, ORD_PS);
            listEl.querySelectorAll("[data-order]").forEach((el) => el.addEventListener("click", () => showOrderSheet(all.find((o) => o.id === el.dataset.order), onBan)));
            bindPager(listEl, "ord", (p) => { ordersPage = p; draw(); }, (s) => { ordersPs = s; ordersPage = 1; lsSet("cp_ps_orders", String(s)); draw(); }, listEl);
        };
        draw();

        $view.querySelectorAll("[data-f]").forEach((c) => c.addEventListener("click", () => {
            ordersFilter = c.dataset.f; ordersPage = 1; haptic();
            $view.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("active", x === c));
            draw();
        }));
        $("q").addEventListener("input", (e) => {
            ordersQuery = e.target.value; ordersPage = 1;
            const top = $("top-q");
            if (top) top.value = ordersQuery;
            draw();
        });
        $("ord-ftog").addEventListener("click", () => {
            haptic("light");
            ordersPanelOpen = !ordersPanelOpen;
            $("ord-panel").hidden = !ordersPanelOpen;
            $("ord-ftog").classList.toggle("on", ordersPanelOpen || ordersActiveFilterCount() > 0);
        });
        $("of-period").addEventListener("change", (e) => {
            ordersPeriod = e.target.value; ordersPage = 1;
            $("of-dates").hidden = ordersPeriod !== "custom";
            draw();
        });
        $("of-from").addEventListener("change", (e) => { ordersFrom = e.target.value; ordersPage = 1; draw(); });
        $("of-to").addEventListener("change", (e) => { ordersTo = e.target.value; ordersPage = 1; draw(); });
        $("of-cat").addEventListener("change", (e) => { ordersCat = e.target.value; ordersPage = 1; draw(); });
        $("of-pmin").addEventListener("input", (e) => { ordersMin = e.target.value.trim(); ordersPage = 1; draw(); });
        $("of-pmax").addEventListener("input", (e) => { ordersMax = e.target.value.trim(); ordersPage = 1; draw(); });
        $("of-sort").addEventListener("change", (e) => { ordersSort = e.target.value; ordersPage = 1; draw(); });
        $("ord-csv").addEventListener("click", () => { haptic("light"); exportOrdersCsv(lastFiltered); });
        $("reload").addEventListener("click", () => { haptic(); renderOrders(null, alive, true); });
    }

    // ---------- Плагины ----------
    // ---------- Где взять плагины ----------
    // Ссылку на свой магазин меняйте здесь (url и handle).
    const SHOPS = [
        { id: "my", ic: "star", tint: "brand", title: "Мой магазин", sub: "Плагины для Cardinal+ с интерфейсом", url: "https://t.me/sqeyeshopbot", handle: "@sqeyeshopbot" },
        { id: "fpc", ic: "puzzle", tint: "blue", title: "Магазин Cardinal", sub: "Официальный канал с плагинами FunPay Cardinal", url: "https://t.me/fpc_plugins", handle: "@fpc_plugins" },
    ];
    // t.me внутри Telegram открываем сразу в Telegram, а не через браузер
    const openTgLink = (url) => { if (inTelegram && tg.openTelegramLink) tg.openTelegramLink(url); else openLink(url); };
    const shopsHtml = () => `${sectionHead("Где взять плагины")}<div class="shops">${SHOPS.map((x) => `
        <button class="shop shop-${x.id}" data-shop="${esc(x.url)}">
            <div class="ic tint-${x.tint}">${icon(x.ic)}</div>
            <div class="body"><div class="t">${esc(x.title)}</div><div class="s">${esc(x.sub)}</div></div>
            <span class="go"><span class="h">${esc(x.handle)}</span>${icon("external")}</span></button>`).join("")}</div>`;
    function bindShops() {
        $view.querySelectorAll("[data-shop]").forEach((b) => b.addEventListener("click", () => { haptic(); openTgLink(b.dataset.shop); }));
    }

    let pluginsQuery = "";
    let pluginsFilter = "all";  // "all" | "on" | "off" | "ui" | "warn"
    let pluginsSort = "status"; // "status" | "name" | "ui"
    const PL_PS = [12, 24, 48];
    let pluginsPage = 1, pluginsPs = lsPageSize("cp_ps_plugins", PL_PS, 12);

    const pluginNeedsAttention = (p) => !!(
        (p.warnings && p.warnings.length) ||
        p.pending_update ||
        (p.license && !p.license.ok)
    );

    let pluginUpdates = {};
    let pluginUpdSettings = null;
    let pluginUpdBusy = false;

    async function openPluginStatsResetSheet() {
        haptic();
        const sh = openSheet(`<div class="detail" id="ps-sheet">
            <div class="head"><div class="ic tint-red" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("trash")}</div>
            <div style="flex:1;min-width:0"><div class="title">Сброс статистики плагинов</div><div class="sub">Выберите плагины, у которых нужно очистить историю</div></div></div>
            <div id="ps-body">${sk(56)}${sk(56)}${sk(56)}</div></div>`);
        const body = sh.querySelector("#ps-body");
        let items = [];
        try { items = (await api("/api/plugins/stats-summary")).plugins || []; }
        catch (e) { if (body) body.innerHTML = errorBox(e); return; }
        if (!document.body.contains(sh)) return;
        const supported = items.filter((p) => p.supported);
        const picked = new Set(supported.filter((p) => p.removable > 0).map((p) => p.uuid));
        if (!supported.length) {
            body.innerHTML = `<div class="muted" style="padding:18px 4px;text-align:center">Нет плагинов с поддерживаемой статистикой</div>
                <button type="button" class="btn secondary" id="ps-close">Закрыть</button>`;
            body.querySelector("#ps-close").addEventListener("click", closeSheet);
            return;
        }
        const renderList = () => {
            const cnt = picked.size;
            body.innerHTML = `
                <div class="hint" style="margin:0 0 10px;line-height:1.45">Настройки, правила, аккаунты, ключи и активные заказы/аренды <b>не затрагиваются</b>.</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
                    <button type="button" class="btn-sm" id="ps-pick-all">Выбрать все с данными</button>
                    <button type="button" class="btn-sm" id="ps-pick-none">Снять выбор</button>
                </div>
                <div class="list" style="max-height:46vh;overflow:auto">${supported.map((p) => `
                    <label class="item" style="cursor:pointer;display:flex;align-items:center;gap:12px">
                        <input type="checkbox" data-ps-uuid="${esc(p.uuid)}" ${picked.has(p.uuid) ? "checked" : ""} style="width:18px;height:18px;flex:none;accent-color:var(--red)">
                        <div class="body" style="min-width:0;flex:1">
                            <div class="t">${esc(p.icon)} ${esc(p.name)}${p.version ? ` <span class="muted" style="font-weight:500;font-size:12px">v${esc(p.version)}</span>` : ""}</div>
                            <div class="s" style="color:${p.removable > 0 ? "var(--text-2)" : "var(--muted)"}">${esc(p.summary)}</div>
                        </div>
                    </label>`).join("")}</div>
                <div style="display:flex;gap:8px;margin-top:14px">
                    <button type="button" class="btn secondary" id="ps-cancel" style="flex:1">Отмена</button>
                    <button type="button" class="btn danger" id="ps-go" style="flex:2" ${cnt ? "" : "disabled"}>Очистить статистику${cnt ? ` (${cnt})` : ""}</button>
                </div>`;
            body.querySelectorAll("[data-ps-uuid]").forEach((cb) => cb.addEventListener("change", () => {
                if (cb.checked) picked.add(cb.dataset.psUuid); else picked.delete(cb.dataset.psUuid);
                const go = body.querySelector("#ps-go");
                if (go) { go.disabled = !picked.size; go.textContent = picked.size ? `Очистить статистику (${picked.size})` : "Очистить статистику"; }
            }));
            body.querySelector("#ps-pick-all").addEventListener("click", () => {
                supported.filter((p) => p.removable > 0).forEach((p) => picked.add(p.uuid));
                renderList();
            });
            body.querySelector("#ps-pick-none").addEventListener("click", () => { picked.clear(); renderList(); });
            body.querySelector("#ps-cancel").addEventListener("click", closeSheet);
            body.querySelector("#ps-go").addEventListener("click", async (e) => {
                const btn = e.currentTarget;
                if (!picked.size) return;
                const ok = await confirmSheet({
                    title: "Очистить статистику?",
                    text: `Выбрано плагинов: ${picked.size}. Завершённая история заказов/аренд и счётчики будут удалены без возможности восстановления.`,
                    okText: "Да, очистить",
                    danger: true,
                });
                if (!ok) return;
                btn.disabled = true;
                try {
                    const r = await api("/api/plugins/reset-stats", { method: "POST", body: { uuids: [...picked] } });
                    closeSheet();
                    notify("success");
                    toast(`Статистика очищена: плагинов ${r.cleared_plugins}, удалено записей ${r.total_removed}`);
                    render(true);
                } catch (err) {
                    toast(err.message, "err");
                    notify("error");
                    btn.disabled = false;
                }
            });
        };
        renderList();
    }

    async function openPluginUpdatesSheet(onSaved) {
        let st = pluginUpdSettings || {};
        try { st = await api("/api/plugins/updates/settings"); pluginUpdSettings = st; } catch (e) {}
        const sh = openSheet(`<div class="detail">
            <div class="head"><div style="flex:1;min-width:0"><div class="title">Обновления из SqeyeShop</div><div class="sub">Безопасные 1-клик обновления по вашей лицензии</div></div></div>
            <div class="list">
                <div class="field"><label for="pu-url">Адрес SqeyeShop (если постоянный домен)</label>
                    <input type="url" id="pu-url" value="${esc(st.sqeye_update_url || "")}" placeholder="https://shop.example.com" autocomplete="off">
                    <div class="hint">Если задан — используется он, а маяк ниже игнорируется.</div></div>
                <div class="field"><label for="pu-beacon">Ссылка на маяк (GitHub Gist Raw JSON)</label>
                    <input type="url" id="pu-beacon" value="${esc(st.sqeye_beacon_url || "")}" placeholder="${esc(st.effective_beacon_url || "https://gist.githubusercontent.com/.../raw/sqeyeshop_endpoint.json")}" autocomplete="off">
                    <div class="hint">Нужно, если SqeyeShop запущен на ПК через Cloudflare-туннель.</div></div>
                <div class="field"><label for="pu-dk">Dev-ключ разработчика (необязательно)</label>
                    <input type="password" id="pu-dk" value="" placeholder="${st.dev_key_set ? `сохранён (${esc(st.dev_key_masked)}) — пусто, чтобы не менять` : "только для копий разработчика без лицензии"}" autocomplete="off">
                    ${st.dev_key_set ? `<div class="hint"><label style="display:inline-flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="pu-dk-clr"> Удалить сохранённый Dev-ключ</label></div>` : ""}</div>
            </div>
            <div style="display:flex;gap:8px;margin-top:14px">
                <button type="button" class="btn secondary" id="pu-cancel" style="flex:1">Отмена</button>
                <button type="button" class="btn" id="pu-save" style="flex:2">Сохранить и проверить</button>
            </div></div>`);
        sh.querySelector("#pu-cancel").addEventListener("click", closeSheet);
        sh.querySelector("#pu-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget; btn.disabled = true;
            try {
                const payload = {
                    sqeye_update_url: sh.querySelector("#pu-url").value.trim(),
                    sqeye_beacon_url: sh.querySelector("#pu-beacon").value.trim(),
                    sqeye_dev_key: sh.querySelector("#pu-dk").value.trim(),
                };
                const clr = sh.querySelector("#pu-dk-clr");
                if (clr && clr.checked) payload.clear_dev_key = true;
                pluginUpdSettings = await api("/api/plugins/updates/settings", { method: "POST", body: payload });
                closeSheet();
                toast("Настройки обновлений сохранены");
                if (onSaved) onSaved();
            } catch (err) { toast(err.message, "err"); notify("error"); btn.disabled = false; }
        });
    }

    async function runPluginCheckUpdates(onDone, silent = false) {
        if (pluginUpdBusy) return;
        pluginUpdBusy = true;
        try {
            const r = await api("/api/plugins/updates/check", { method: "POST", body: {} });
            pluginUpdates = r.updates || {};
            pluginUpdSettings = r.settings || pluginUpdSettings;
            const cnt = Object.values(pluginUpdates).filter((u) => u && u.available).length;
            if (!silent) toast(cnt ? `Найдено обновлений: ${cnt}` : "У вас установлены свежие версии");
            if (onDone) onDone();
        } catch (e) {
            if (!silent) { toast(e.message, "err"); notify("error"); }
        } finally {
            pluginUpdBusy = false;
        }
    }

    async function runApplyPluginUpdate(uuid, name, btn) {
        if (btn) btn.disabled = true;
        try {
            const r = await api("/api/plugins/updates/apply", { method: "POST", body: { uuid } });
            if (pluginUpdates[uuid]) pluginUpdates[uuid] = { ...pluginUpdates[uuid], available: false };
            notify("success");
            toast(r.restart ? `«${r.name || name}» v${r.version} установлен — нужен перезапуск Cardinal` : `«${r.name || name}» обновлён до v${r.version}`);
            render(true);
        } catch (e) {
            toast(e.message, "err"); notify("error");
            if (btn) btn.disabled = false;
        }
    }

    async function renderPlugins(_, alive) {
        const desk = isDesktop();
        paint(pageHead("Плагины") + `<div class="pl-stats">${sk(82, 0).repeat(desk ? 4 : 2)}</div>` + `<div class="p-grid">${sk(176, 0).repeat(desk ? 3 : 2)}</div>`);
        let d;
        try { d = await api("/api/plugins"); } catch (e) { if (alive()) paint(pageHead("Плагины") + errorBox(e)); return; }
        if (!alive()) return;

        const all = d.plugins || [];
        const headRight = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${all.length ? `<button type="button" class="btn-sm" id="pl-check-upd" title="Проверить обновления в SqeyeShop">${icon("refresh")}<span>${desk ? "Проверить обновления" : "Обновления"}</span></button>` : ""}
            ${all.length ? `<button type="button" class="btn-sm" id="pl-reset-stats" title="Сбросить статистику выбранных плагинов">${icon("trash")}<span>${desk ? "Статистика" : "Сброс"}</span></button>` : ""}
            ${installBtn(!desk)}
            <button class="icon-btn" id="pl-reload" title="Обновить список" aria-label="Обновить">${icon("refresh")}</button></div>`;

        if (!all.length) {
            paint(pageHead("Плагины", "", headRight) + emptyBox("puzzle", "Плагинов пока нет", "Установите плагин из файла .py — он заработает сразу, без перезапуска Cardinal")
                + `<div style="display:flex;justify-content:center;margin-top:-24px">${installBtn()}</div>` + shopsHtml());
            bindInstall();
            bindShops();
            $("pl-reload").addEventListener("click", () => { haptic(); render(true); });
            return;
        }

        const pendingList = all.filter((p) => p.pending_update);
        const pendingBanner = pendingList.length ? `<div class="banner upd-banner" style="margin-bottom:14px">
            <div class="ring">${icon("refresh")}</div>
            <div class="grow"><div class="t">Ждут перезапуска: ${pendingList.length} ${plural(pendingList.length, "плагин", "плагина", "плагинов")}</div>
            <div class="s">${esc(pendingList.map((p) => `${p.name} v${p.pending_update.version}`).join(", "))}</div></div>
            <button class="btn-sm primary" id="pl-restart-all">${icon("refresh")}<span>Перезапустить</span></button></div>` : "";

        const sub = `${all.length} ${plural(all.length, "плагин", "плагина", "плагинов")} · ${all.filter((p) => p.enabled).length} вкл. · ${all.filter((p) => p.has_ui).length} с интерфейсом`;
        const searchHtml = `<label class="search">${icon("search")}<input id="pl-q" type="search" placeholder="Поиск по названию, описанию, автору или /команде" value="${esc(pluginsQuery)}" autocomplete="off"></label>`;
        const sortHtml = `<select class="pl-sort" id="pl-sort" aria-label="Сортировка">
            <option value="status" ${pluginsSort === "status" ? "selected" : ""}>Сначала включённые</option>
            <option value="ui" ${pluginsSort === "ui" ? "selected" : ""}>Сначала с UI</option>
            <option value="name" ${pluginsSort === "name" ? "selected" : ""}>По алфавиту (А–Я)</option>
        </select>`;

        paint(`${pageHead("Плагины", sub, headRight)}
            <div id="pl-upd-banner"></div>
            ${pendingBanner}
            <div class="pl-stats" id="pl-stats"></div>
            <div class="${desk ? "toolbar pl-toolbar" : "pl-m-tools"}">
                ${searchHtml}
                <div class="pl-ctrl-row"><div id="pl-chips" class="pl-chips-wrap"></div>${sortHtml}</div>
            </div>
            <div id="pl-grid-wrap"></div>
            <div class="note">Плагины с меткой <b>UI</b> настраиваются прямо здесь. Остальные — через бота, как в обычном Cardinal.</div>
            ${shopsHtml()}`);

        const cardHtml = (p) => {
            const cmds = Object.keys(p.commands || {});
            const cmdRow = cmds.length ? `<div class="p-cmds">${cmds.slice(0, 3).map((c) => `<span>/${esc(c)}</span>`).join("")}${cmds.length > 3 ? `<span>+${cmds.length - 3}</span>` : ""}</div>` : "";
            const cap = p.has_page ? "Веб-панель" : p.has_ui ? "Настройки здесь" : p.has_tg_settings ? "Настройки в боте" : "Без настроек";
            const att = pluginNeedsAttention(p);
            const upd = pluginUpdates[p.uuid];
            const updBadge = upd && upd.available ? `<span class="badge closed plain">→ v${esc(upd.version)}</span>` : (upd && upd.revoked ? `<span class="badge refunded plain">обновления отозваны</span>` : "");
            return `<div class="p-card ${p.enabled ? "" : "off"}${att ? " att" : ""}" data-uuid="${esc(p.uuid)}" role="button">
                <div class="top">
                    <div class="p-icon ${p.enabled ? "on" : ""}">${esc(p.icon)}</div>
                    <div class="p-head">
                        <div class="name"><span class="txt">${esc(p.name)}</span></div>
                        <div class="ver"><span class="p-dot ${p.enabled ? "on" : ""}"></span>v${esc(p.version)} · ${credLink(p.credits)}</div>
                    </div>
                    <span data-stop>${sw(`data-toggle="${esc(p.uuid)}"`, p.enabled)}</span>
                </div>
                <div class="p-badges">
                    ${p.has_ui ? `<span class="badge ui plain">UI</span>` : ""}
                    ${updBadge}${warnBadge(p)}${pendBadge(p)}${licBadge(p)}
                </div>
                <div class="desc">${esc(p.description || "Без описания")}</div>
                ${cmdRow}
                <div class="foot">
                    <span class="p-cap">${cap}</span>
                    <div class="p-foot-acts">
                        ${upd && upd.available ? `<button type="button" class="p-mini-btn primary" data-stop data-papply="${esc(p.uuid)}" title="Обновить до v${esc(upd.version)} из SqeyeShop"><span>Обновить</span></button>` : ""}
                        <button type="button" class="p-mini-btn" data-stop data-pupd="${esc(p.uuid)}" title="Обновить из файла .py">${icon("upload")}<span>.py</span></button>
                        <span class="p-open">Открыть${icon("chevron")}</span>
                    </div>
                </div>
            </div>`;
        };

        const renderUpdBanner = () => {
            const box = $("pl-upd-banner");
            if (!box) return;
            const avail = all.filter((p) => pluginUpdates[p.uuid] && pluginUpdates[p.uuid].available);
            if (!avail.length) { box.innerHTML = ""; return; }
            box.innerHTML = `<div class="banner upd-banner" style="margin-bottom:14px">
                <div class="ring">${icon("sparkle")}</div>
                <div class="grow"><div class="t">Доступны обновления плагинов: ${avail.length}</div>
                <div class="s">${esc(avail.map((p) => `${p.name} → v${pluginUpdates[p.uuid].version}`).join(", "))}</div></div>
                <button type="button" class="btn-sm primary" id="pl-upd-all">${icon("refresh")}<span>Обновить все (${avail.length})</span></button></div>`;
            const btnAll = $("pl-upd-all");
            if (btnAll) btnAll.addEventListener("click", async (e) => {
                const b = e.currentTarget; b.disabled = true;
                try {
                    const r = await api("/api/plugins/updates/apply", { method: "POST", body: { all: true, uuids: avail.map((x) => x.uuid) } });
                    const okN = (r.updated || []).length, failN = (r.failed || []).length;
                    if (okN) { notify("success"); toast(`Обновлено плагинов: ${okN}${failN ? `, ошибок: ${failN}` : ""}`); }
                    else if (failN) { notify("error"); toast(`Ошибка обновления: ${r.failed[0].error}`, "err"); }
                    (r.updated || []).forEach((u) => { if (pluginUpdates[u.uuid]) pluginUpdates[u.uuid] = { ...pluginUpdates[u.uuid], available: false }; });
                    render(true);
                } catch (err) { toast(err.message, "err"); notify("error"); b.disabled = false; }
            });
        };

        const drawAll = () => {
            const enabledN = all.filter((p) => p.enabled).length;
            const offN = all.length - enabledN;
            const uiN = all.filter((p) => p.has_ui).length;
            const attN = all.filter(pluginNeedsAttention).length;

            $("pl-stats").innerHTML = `
                <div class="pl-st-tile"><div class="ic tint-blue">${icon("puzzle")}</div><div><div class="v tnum">${all.length}</div><div class="l">Всего</div></div></div>
                <div class="pl-st-tile"><div class="ic tint-green">${icon("check")}</div><div><div class="v tnum" id="cnt-on">${enabledN}</div><div class="l">Работают</div></div></div>
                <div class="pl-st-tile"><div class="ic tint-brand">${icon("sparkle")}</div><div><div class="v tnum">${uiN}</div><div class="l">С UI</div></div></div>
                <button type="button" class="pl-st-tile ${attN ? "warn clickable" : ""}" id="pl-st-att">
                    <div class="ic ${attN ? "tint-amber" : "tint-green"}">${icon(attN ? "alert" : "shield")}</div>
                    <div><div class="v tnum">${attN || "OK"}</div><div class="l">${attN ? "Внимание" : "Без проблем"}</div></div>
                </button>`;
            const attBtn = $("pl-st-att");
            if (attBtn && attN) attBtn.addEventListener("click", () => { pluginsFilter = pluginsFilter === "warn" ? "all" : "warn"; pluginsPage = 1; haptic("light"); drawAll(); });

            const chipDefs = [
                ["all", "Все", all.length],
                ["on", "Включённые", enabledN],
                ...(offN ? [["off", "Выключенные", offN]] : []),
                ...(uiN ? [["ui", "С UI", uiN]] : []),
                ...(attN ? [["warn", "Внимание", attN]] : []),
            ];
            if (!chipDefs.some(([k]) => k === pluginsFilter)) pluginsFilter = "all";
            $("pl-chips").innerHTML = `<div class="chips">${chipDefs.map(([k, l, n]) =>
                `<button type="button" class="chip ${pluginsFilter === k ? "active" : ""}" data-pf="${k}">${l}<span class="n">${n}</span></button>`).join("")}</div>`;
            $("pl-chips").querySelectorAll("[data-pf]").forEach((b) => b.addEventListener("click", () => {
                pluginsFilter = b.dataset.pf; pluginsPage = 1; haptic("light"); drawAll();
            }));

            const q = pluginsQuery.trim().toLowerCase();
            let list = all.filter((p) => {
                if (pluginsFilter === "on" && !p.enabled) return false;
                if (pluginsFilter === "off" && p.enabled) return false;
                if (pluginsFilter === "ui" && !p.has_ui) return false;
                if (pluginsFilter === "warn" && !pluginNeedsAttention(p)) return false;
                if (q) {
                    const cmds = Object.keys(p.commands || {}).map((c) => "/" + c).join(" ");
                    if (![p.name, p.description, p.credits, p.version, cmds].some((x) => String(x || "").toLowerCase().includes(q))) return false;
                }
                return true;
            });
            if (pluginsSort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name, "ru"));
            else if (pluginsSort === "ui") list = [...list].sort((a, b) => (b.has_ui - a.has_ui) || (b.enabled - a.enabled) || a.name.localeCompare(b.name, "ru"));
            else list = [...list].sort((a, b) => (b.enabled - a.enabled) || (pluginNeedsAttention(b) - pluginNeedsAttention(a)) || a.name.localeCompare(b.name, "ru"));

            const wrap = $("pl-grid-wrap");
            if (!list.length) {
                wrap.innerHTML = emptyBox("search", "Ничего не нашлось", "Попробуйте другой запрос или сбросьте фильтр", `<div style="margin-top:14px"><button class="btn-sm primary" id="pl-reset">Сбросить фильтры</button></div>`);
                const rst = $("pl-reset");
                if (rst) rst.addEventListener("click", () => { pluginsQuery = ""; pluginsFilter = "all"; pluginsPage = 1; $("pl-q").value = ""; drawAll(); });
                return;
            }
            const pg = paginate(list, pluginsPage, pluginsPs); pluginsPage = pg.page;
            wrap.innerHTML = `<div class="p-grid">${pg.slice.map(cardHtml).join("")}</div>${pagerHtml("pl", pg, pluginsPs, PL_PS)}`;
            bindPager(wrap, "pl", (p) => { pluginsPage = p; drawAll(); }, (s) => { pluginsPs = s; pluginsPage = 1; lsSet("cp_ps_plugins", String(s)); drawAll(); }, wrap);
            bindTgLinks(wrap);
            wrap.querySelectorAll("[data-uuid]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-stop]")) return;
                haptic();
                push({ type: "plugin", uuid: el.dataset.uuid });
            }));
            wrap.querySelectorAll("[data-papply]").forEach((b) => b.addEventListener("click", (e) => {
                e.stopPropagation();
                const pl = all.find((x) => x.uuid === b.dataset.papply);
                runApplyPluginUpdate(b.dataset.papply, pl ? pl.name : "", b);
            }));
            wrap.querySelectorAll("[data-pupd]").forEach((b) => b.addEventListener("click", (e) => {
                e.stopPropagation();
                const pl = all.find((x) => x.uuid === b.dataset.pupd);
                if (pl) pickPyFile((f) => startInstall(f, pl));
            }));
            wrap.querySelectorAll("[data-toggle]").forEach((inp) => inp.addEventListener("change", async () => {
                const pl = all.find((x) => x.uuid === inp.dataset.toggle);
                await togglePlugin(inp.dataset.toggle, inp);
                if (pl) pl.enabled = inp.checked;
                drawAll();
            }));
        };

        renderUpdBanner();
        drawAll();
        bindInstall();
        bindShops();
        $("pl-q").addEventListener("input", (e) => { pluginsQuery = e.target.value; pluginsPage = 1; drawAll(); });
        $("pl-sort").addEventListener("change", (e) => { pluginsSort = e.target.value; pluginsPage = 1; drawAll(); });
        $("pl-reload").addEventListener("click", () => { haptic(); render(true); });
        $("pl-check-upd").addEventListener("click", async (e) => {
            const btn = e.currentTarget; btn.disabled = true;
            try { await runPluginCheckUpdates(() => { if (alive()) { renderUpdBanner(); drawAll(); } }); }
            finally { if (btn) btn.disabled = false; }
        });
        if ($("pl-reset-stats")) $("pl-reset-stats").addEventListener("click", () => openPluginStatsResetSheet());
        const devTitle = document.querySelector(".page-head h1");
        if (devTitle) {
            let devClicks = 0, devTimer = null;
            devTitle.addEventListener("click", () => {
                devClicks++;
                clearTimeout(devTimer);
                if (devClicks >= 5) {
                    devClicks = 0;
                    openPluginUpdatesSheet(() => runPluginCheckUpdates(() => { if (alive()) { renderUpdBanner(); drawAll(); } }));
                } else {
                    devTimer = setTimeout(() => { devClicks = 0; }, 2500);
                }
            });
        }
        if ($("pl-restart-all")) $("pl-restart-all").addEventListener("click", () => restartSheet());
        api("/api/plugins/updates").then((r) => {
            if (!alive() || !r) return;
            pluginUpdates = r.updates || {};
            pluginUpdSettings = r.settings || null;
            renderUpdBanner();
            drawAll();
            if (r.settings && r.settings.configured && (!r.checked_at || (Date.now() / 1000 - r.checked_at) > 600)) {
                runPluginCheckUpdates(() => { if (alive()) { renderUpdBanner(); drawAll(); } }, true);
            }
        }).catch(() => {});
    }

    // ---------- Установка плагина из файла ----------
    const installBtn = (compact = false) => `<button class="btn-sm primary" id="pl-install">${icon("upload")}<span>${compact ? "Установить" : "Установить плагин"}</span></button>`;

    function pickPyFile(cb) {
        haptic();
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = ".py,text/x-python,text/plain";
        inp.style.display = "none";
        document.body.append(inp);
        inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) cb(f); });
        inp.click();
    }
    function bindInstall() {
        const b = $("pl-install");
        if (b) b.addEventListener("click", () => pickPyFile((f) => startInstall(f)));
    }

    // Обновление: на сколько меняется версия и что это значит
    function versionDiff(info) {
        const note = {
            newer: ["ok", "Новая версия. Старая сохранится — если что-то пойдёт не так, её можно вернуть кнопкой «Прошлые версии»."],
            same: ["warn", "Версия в файле та же, что сейчас. Если вы меняли плагин — проверьте строку VERSION в файле или что выбран новый файл."],
            older: ["warn", "В файле более старая версия — это откат. Текущая версия тоже сохранится."],
        }[info.version_cmp] || ["ok", "Старая версия сохранится — её можно вернуть кнопкой «Прошлые версии»."];
        return `<div class="ver-diff"><div><div class="k">Сейчас</div><div class="v">v${esc(info.current_version)}</div></div>
                <span class="arr">${icon("chevron")}</span><div><div class="k">${info.version_cmp === "older" ? "Откат на" : "Станет"}</div><div class="v ${info.version_cmp === "newer" ? "up" : ""}">v${esc(info.version)}</div></div></div>
            <div class="inst-checks" style="margin-bottom:12px"><div class="chk ${note[0]}">${icon(note[0] === "ok" ? "check" : "alert")}<span>${esc(note[1])}${info.pending_version ? ` Уже ждёт перезапуска: v${esc(info.pending_version)}.` : ""} Новая версия заработает после перезапуска Cardinal.</span></div></div>`;
    }

    async function startInstall(file, expect = null) {
        const sh = openSheet(`<div class="detail" id="inst">
            <div class="head"><div class="ic tint-brand">${icon(expect ? "refresh" : "upload")}</div><div style="flex:1;min-width:0"><div class="title">${expect ? `Обновление «${esc(expect.name)}»` : "Установка плагина"}</div><div class="sub">${esc(file.name)}</div></div></div>
            ${sk(120)}${sk(58)}</div>`);
        const box = sh.querySelector("#inst");
        const fail = (msg) => {
            box.innerHTML = box.querySelector(".head").outerHTML + errorBox({ message: msg })
                + `<div style="margin-top:14px"><button class="btn secondary" id="inst-close">Закрыть</button></div>`;
            box.querySelector("#inst-close").addEventListener("click", () => closeSheet());
            notify("error");
        };
        if (!/\.py$/i.test(file.name)) return fail("Нужен файл плагина с расширением .py");
        if (file.size > 700 * 1024) return fail("Файл слишком большой (больше 700 КБ).");
        let source, info;
        try { source = await file.text(); } catch (e) { return fail("Не удалось прочитать файл."); }
        const expect_uuid = expect ? expect.uuid : undefined;
        try { info = await api("/api/plugins/inspect", { method: "POST", body: { filename: file.name, source, expect_uuid } }); }
        catch (e) { return fail(e.message); }
        if (!document.body.contains(sh)) return;

        const danger = info.checks.some((c) => c.level === "danger");
        const checks = info.checks.length
            ? `<div class="inst-checks">${info.checks.map((c) => `<div class="chk ${c.level}">${icon(c.level === "info" ? "sparkle" : "alert")}<span>${esc(c.text)}</span></div>`).join("")}</div>`
            : `<div class="inst-checks"><div class="chk ok">${icon("shield")}<span>Ничего подозрительного в коде не нашлось.</span></div></div>`;
        box.innerHTML = `
            <div class="head"><div class="ic tint-brand">${icon("puzzle")}</div><div style="flex:1;min-width:0"><div class="title">${esc(info.name)}${info.has_ui ? `<span class="badge ui plain" style="margin-left:6px;vertical-align:3px">UI</span>` : ""}</div><div class="sub">v${esc(info.version)}${info.credits ? ` · ${esc(info.credits)}` : ""}</div></div></div>
            ${info.update ? (expect ? versionDiff(info) : `<div class="warn-box" style="margin-top:0">${icon("refresh")}<div><p>Этот плагин уже установлен (v${esc(info.current_version)} → v${esc(info.version)}). Файл заменится новым, старая версия сохранится — её можно вернуть на странице плагина. Обновление заработает после перезапуска Cardinal.</p></div></div>`) : ""}
            ${info.description ? `<div class="plugin-desc" style="margin-bottom:12px">${esc(info.description)}</div>` : ""}
            ${sectionHead("Проверка кода")}
            ${checks}
            <div class="note" style="margin:10px 4px 14px">Плагин получает полный доступ к аккаунту FunPay и к компьютеру, на котором запущен Cardinal. Проверка ищет только явные признаки и не гарантирует безопасность. Ставьте плагины от тех, кому доверяете.</div>
            ${danger ? `<label class="trust"><input type="checkbox" id="inst-trust"><span>Я понимаю риск и доверяю автору плагина</span></label>` : ""}
            <button class="btn" id="inst-go" ${danger ? "disabled" : ""}>${icon(info.update ? "refresh" : "upload")}<span>${info.update ? "Обновить" : "Установить"}</span></button>
            <button class="btn secondary" id="inst-cancel">Отмена</button>`;
        const go = box.querySelector("#inst-go");
        const trust = box.querySelector("#inst-trust");
        if (trust) trust.addEventListener("change", () => { go.disabled = !trust.checked; haptic(); });
        box.querySelector("#inst-cancel").addEventListener("click", () => closeSheet());
        go.addEventListener("click", async () => {
            haptic("medium");
            go.disabled = true;
            go.querySelector("span").textContent = info.update ? "Обновляю…" : "Устанавливаю…";
            let r;
            try { r = await api("/api/plugins/install", { method: "POST", body: { filename: file.name, source, expect_uuid } }); }
            catch (e) { go.disabled = false; go.querySelector("span").textContent = "Попробовать ещё раз"; toast(e.message, "err"); notify("error"); return; }
            notify("success");
            if (r.restart_required) return askRestart(box, r);
            closeSheet();
            toast(`«${r.name}» установлен и уже работает`);
            if (stack.length === 0 && currentTab === "plugins") render(true);
        });
    }

    // Входная дверь работает: ждём, пока Cardinal поднимется, и обновляем приложение — заново открывать не нужно
    async function waitRestart(box, title = "Cardinal перезапускается") {
        box.innerHTML = `<div class="empty" style="padding:28px 12px 12px"><div class="e spin">${icon("refresh")}</div><div class="h">${esc(title)}</div>Подождите несколько секунд — приложение подключится само.</div>`;
        await new Promise((r) => setTimeout(r, 2500));
        for (let i = 0; i < 90; i++) {
            try { await api("/api/me"); notify("success"); toast("Cardinal снова работает"); setTimeout(() => location.reload(), 600); return; }
            catch (e) { await new Promise((r) => setTimeout(r, 2000)); }
        }
        box.innerHTML = `<div class="empty" style="padding:28px 12px 12px"><div class="e">${icon("alert")}</div><div class="h">Cardinal долго не отвечает</div>${inTelegram
            ? "Проверьте окно Cardinal на компьютере и откройте приложение заново кнопкой в боте."
            : "Проверьте окно Cardinal на компьютере и отправьте боту <code>/web</code>."}</div>`;
    }
    function askRestart(box, r) {
        box.innerHTML = `
            <div class="head"><div class="ic tint-green">${icon("check")}</div><div style="flex:1;min-width:0"><div class="title">Обновление сохранено</div><div class="sub">${esc(r.name)} v${esc(r.version)}</div></div></div>
            <div class="plugin-desc" style="margin-bottom:14px">Чтобы новая версия заработала, Cardinal нужно перезапустить. Это займёт около 30 секунд.<br><br>После перезапуска у приложения будет новый адрес: ${inTelegram ? "закройте его и откройте заново кнопкой в боте." : "получите новую ссылку командой <code>/web</code> в боте."}</div>
            <button class="btn" id="rs-go">${icon("refresh")}<span>Перезапустить сейчас</span></button>
            <button class="btn secondary" id="rs-later">Позже</button>`;
        box.querySelector("#rs-later").addEventListener("click", () => {
            closeSheet();
            toast("Обновление заработает после перезапуска Cardinal");
            if (stack.length === 0 ? currentTab === "plugins" : stack[stack.length - 1].type === "plugin") render(true);  // показать плашку «ждёт перезапуска»
        });
        box.querySelector("#rs-go").addEventListener("click", () => runRestart(box));
    }
    // Перезапустить Cardinal и показать, что делать дальше (с «входной дверью» — ждём и подключаемся сами)
    async function runRestart(box) {
        haptic("medium");
        const go = box.querySelector("#rs-go");
        if (go) go.disabled = true;
        try { await api("/api/restart", { method: "POST", body: {} }); }
        catch (e) { if (go) go.disabled = false; toast(e.message, "err"); notify("error"); return; }
        if (state.keepAlive) return waitRestart(box);
        box.innerHTML = `<div class="empty" style="padding:28px 12px 12px"><div class="e spin">${icon("refresh")}</div><div class="h">Cardinal перезапускается</div>${inTelegram
            ? "Через полминуты откройте приложение заново кнопкой в боте."
            : "Через полминуты отправьте боту <code>/web</code> и войдите по новой ссылке."}</div>
            ${inTelegram ? `<button class="btn" id="rs-close">Закрыть приложение</button>` : ""}`;
        const c = box.querySelector("#rs-close");
        if (c) c.addEventListener("click", () => { try { tg.close(); } catch (e) {} });
    }
    // Настройки → «Перезапустить Cardinal»
    function restartSheet() {
        haptic("medium");
        const sh = openSheet(`<div class="detail" id="rs-box"></div>`);
        const box = sh.querySelector("#rs-box");
        const after = state.keepAlive
            ? "Приложение останется открытым и подключится само — адрес не изменится."
            : inTelegram ? "После перезапуска откройте приложение заново кнопкой в боте."
            : "После перезапуска получите новую ссылку командой <code>/web</code> в боте.";
        box.innerHTML = `
            <div class="head"><div class="ic tint-red">${icon("power")}</div><div style="flex:1;min-width:0"><div class="title">Перезапустить Cardinal</div><div class="sub">Займёт около 30 секунд</div></div></div>
            <div class="plugin-desc" style="margin-bottom:14px">Cardinal закроется и запустится заново: подхватит новые настройки, плагины и библиотеки. ${after}<br><br>Пока он перезапускается, автоответы и автовыдача не работают — лучше не делать этого, когда идёт поток заказов.</div>
            <button class="btn" id="rs-go">${icon("power")}<span>Перезапустить</span></button>
            <button class="btn secondary" id="rs-no">Отмена</button>`;
        box.querySelector("#rs-no").addEventListener("click", () => closeSheet());
        box.querySelector("#rs-go").addEventListener("click", () => runRestart(box));
    }

    // ---------- прошлые версии плагина (копии, которые сохраняет обновление) ----------
    async function loadBackups(p, alive) {
        let list = [];
        try { list = (await api(`/api/plugins/${p.uuid}/backups`)).backups; } catch (e) { return; }
        const b = $("pl-backups");
        if (!alive() || !b || !list.length) return;
        b.hidden = false;
        const s = $("pl-backups-s");
        if (s) s.textContent = `${list.length} ${plural(list.length, "копия", "копии", "копий")} · последняя v${list[0].version}`;
        b.addEventListener("click", () => backupsSheet(p, list));
    }
    function backupsSheet(p, list) {
        haptic();
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-gray">${icon("history")}</div><div style="flex:1;min-width:0"><div class="title">Прошлые версии</div><div class="sub">${esc(p.name)} · работает v${esc(p.version)}${p.pending_update ? `, после перезапуска — v${esc(p.pending_update.version)}` : ""}</div></div></div>
            <div class="list">${list.map((b, i) => `<div class="item"><div class="ic tint-gray">${icon("restore")}</div>
                <div class="body"><div class="t">v${esc(b.version)}</div><div class="s">сохранена ${new Date(b.time * 1000).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</div></div>
                <button class="btn-sm" data-rb="${i}">Вернуть</button></div>`).join("")}</div>
            <div class="note">Копия появляется при каждом обновлении. Если вернуть старую версию, текущая тоже сохранится — передумаете, вернёте и её. Работать будет после перезапуска Cardinal.</div></div>`);
        sh.querySelectorAll("[data-rb]").forEach((btn) => btn.addEventListener("click", async () => {
            const b = list[+btn.dataset.rb];
            if (!(await confirmDialog(`Вернуть «${p.name}» к версии v${b.version}?\n\nТекущая версия v${p.version} сохранится. Заработает после перезапуска Cardinal.`))) return;
            btn.disabled = true;
            try {
                const r = await api(`/api/plugins/${p.uuid}/rollback`, { method: "POST", body: { file: b.file } });
                notify("success");
                askRestart(sh.querySelector(".detail"), r);
            } catch (e) { btn.disabled = false; toast(e.message, "err"); notify("error"); }
        }));
    }

    async function togglePlugin(uuid, inp) {
        haptic("medium");
        inp.disabled = true;
        try {
            const r = await api(`/api/plugins/${uuid}/toggle`, { method: "POST", body: { enabled: inp.checked } });
            inp.checked = r.enabled;
            toast(r.enabled ? "Плагин включён" : "Плагин выключен");
        } catch (e) { inp.checked = !inp.checked; toast(e.message, "err"); notify("error"); }
        finally { inp.disabled = false; }
    }

    function fieldHtml(f, value) {
        const id = `f_${f.key}`;
        const hint = f.hint ? `<div class="hint">${esc(f.hint)}</div>` : "";
        switch (f.type) {
            case "section":
                return `</div>${sectionHead(f.label)}<div class="list">`;
            case "toggle":
                return `<div class="field row"><div class="grow"><label for="${id}">${esc(f.label)}</label>${hint}</div>${sw(`id="${id}" data-key="${esc(f.key)}"`, value)}</div>`;
            case "textarea":
                return `<div class="field"><label for="${id}">${esc(f.label)}</label>
                    <textarea id="${id}" data-key="${esc(f.key)}" placeholder="${esc(f.placeholder || "")}">${esc(value)}</textarea>${hint}</div>`;
            case "number":
                return `<div class="field"><label for="${id}">${esc(f.label)}</label>
                    <input type="number" inputmode="decimal" id="${id}" data-key="${esc(f.key)}" value="${esc(value)}"
                        ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.max !== undefined ? `max="${f.max}"` : ""}>${hint}</div>`;
            case "select":
                return `<div class="field"><label for="${id}">${esc(f.label)}</label>
                    <select id="${id}" data-key="${esc(f.key)}">${(f.options || []).map(([v, l]) =>
                        `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>${hint}</div>`;
            default:
                return `<div class="field"><label for="${id}">${esc(f.label)}</label>
                    <input type="text" id="${id}" data-key="${esc(f.key)}" value="${esc(value)}" placeholder="${esc(f.placeholder || "")}">${hint}</div>`;
        }
    }

    async function renderPlugin(screen, alive) {
        paint(`<div class="skeleton" style="width:76px;height:76px;border-radius:24px;margin:6px auto 14px"></div>` + sk(22, 26, 8) + sk(58) + sk(220));
        let p;
        try { p = await api(`/api/plugins/${screen.uuid}`); } catch (e) { if (alive()) paint(errorBox(e)); return; }
        if (!alive()) return;
        const desk = isDesktop();

        const settings = p.settings.length
            ? sectionHead("Настройки") + `<div class="list">${p.settings.map((f) => fieldHtml(f, p.values[f.key])).join("")}</div>` : "";
        const tgOnly = !p.has_ui && p.has_tg_settings
            ? `<div class="list" style="margin-top:10px"><div class="item">
                    <div class="ic tint-blue">${icon("tg")}</div>
                    <div class="body"><div class="t">Настройки в боте</div><div class="s">/menu → Плагины → ${esc(p.name)}</div></div></div></div>` : "";
        const lic = p.license;
        const licTitle = lic ? (lic.dev ? "Копия разработчика" : lic.ok ? "Лицензия действует" : "Лицензия не подходит") : "";
        const buyBtn = lic && !lic.ok && lic.shop ? `<button class="btn-sm primary" data-tg="https://t.me/${esc(lic.shop.replace("@", ""))}">${icon("lock")}<span>Купить в ${esc(lic.shop)}</span></button>` : "";
        const buyShort = lic && !lic.ok && lic.shop ? `<button class="btn-sm primary" data-tg="https://t.me/${esc(lic.shop.replace("@", ""))}">Купить</button>` : "";
        const licItem = lic ? `<div class="item"><div class="ic ${lic.ok ? "tint-green" : "tint-red"}">${icon(lic.ok ? "shield" : "lock")}</div>
            <div class="body"><div class="t">${licTitle}</div><div class="s">${esc(lic.text)}</div></div>${buyShort}</div>` : "";
        const licBanner = lic && !lic.ok ? `<div class="banner lic-banner"><div class="ring">${icon("lock")}</div>
            <div class="grow"><div class="t">Плагин не работает: лицензия не подходит</div><div class="s">${esc(lic.text)}. Лицензия привязана к одному аккаунту FunPay.</div></div>${buyBtn}</div>` : "";
        const pu = p.pending_update;
        const pending = pu ? `<div class="banner upd-banner"><div class="ring">${icon("refresh")}</div>
            <div class="grow"><div class="t">Новая версия v${esc(pu.version)} установлена</div><div class="s">Заработает после перезапуска Cardinal — сейчас работает v${esc(p.version)}</div></div>
            <button class="btn-sm primary" id="pl-restart">${icon("refresh")}<span>Перезапустить</span></button></div>` : "";
        const commands = Object.keys(p.commands || {}).length
            ? sectionHead("Команды бота") + `<div class="list">${Object.entries(p.commands).map(([c, h]) =>
                `<div class="item"><div class="ic tint-gray">${icon("terminal")}</div><div class="body"><div class="t">/${esc(c)}</div><div class="s">${esc(h)}</div></div></div>`).join("")}</div>` : "";
        const hero = `
            <div class="card pl-m-hero">
                <div class="pl-m-top">
                    <div class="p-icon ${p.enabled ? "on" : ""}">${esc(p.icon)}</div>
                    <div class="grow">
                        <div class="name">${esc(p.name)}</div>
                        <div class="meta"><span class="p-dot ${p.enabled ? "on" : ""}" id="pl-dot"></span>v${esc(p.version)} · ${credLink(p.credits)}</div>
                    </div>
                    <label class="pl-m-sw"><span id="pl-state">${p.enabled ? "Вкл" : "Выкл"}</span>${sw('id="pl-enabled"', p.enabled)}</label>
                </div>
                ${lic ? `<div class="pl-m-lic ${lic.ok ? "ok" : "bad"}">${icon(lic.ok ? "shield" : "lock")}<span class="grow">${esc(licTitle)} · ${esc(lic.text)}</span>${buyShort}</div>` : ""}
                <div class="pl-m-acts">
                    <button type="button" class="btn-sm" id="pl-update">${icon("upload")}<span>Обновить .py</span></button>
                    <button type="button" class="btn-sm" id="pl-backups" hidden>${icon("history")}<span>Версии</span></button>
                    <button type="button" class="btn-sm danger-sm" id="pl-delete">${icon("trash")}<span>Удалить</span></button>
                </div>
            </div>
            ${pending}${tgOnly}`;
        const page = p.page_url ? sectionHead(p.page_title || "Страница плагина") + `<iframe class="plugin-frame" id="pl-frame" src="${esc(p.page_url)}" allow="clipboard-write"></iframe>` : "";

        if (desk) {
            // Панель: шапка плагина одной строкой, а интерфейс и настройки — на всю ширину
            const body = p.page_first ? page + settings : settings + page;
            paint(`
                <div class="panel pl-bar">
                    <button class="icon-btn sm" id="pl-back" title="Все плагины" aria-label="Все плагины">${icon("chevron", "flip")}</button>
                    <div class="p-icon ${p.enabled ? "on" : ""}">${esc(p.icon)}</div>
                    <div class="body"><div class="t">${esc(p.name)}</div><div class="s"><span class="p-dot ${p.enabled ? "on" : ""}" id="pl-dot"></span>Версия ${esc(p.version)} · ${credLink(p.credits)}${lic && lic.ok ? ` · <span class="lic-ok">${icon("shield")}${esc(lic.dev ? "копия разработчика" : lic.text)}</span>` : ""}</div></div>
                    <label class="pl-sw"><span id="pl-state">${p.enabled ? "Включён" : "Выключен"}</span>${sw('id="pl-enabled"', p.enabled)}</label>
                    <span class="sep"></span>
                    <button class="btn-sm" id="pl-backups" hidden title="Вернуть сохранённую копию">${icon("history")}<span>Прошлые версии</span></button>
                    <button class="btn-sm" id="pl-update" title="Загрузить новую версию файла .py">${icon("upload")}<span>Обновить</span></button>
                    <button class="btn-sm danger-sm" id="pl-delete">${icon("trash")}<span>Удалить</span></button>
                </div>
                ${licBanner}${pending}<div id="pl-shop-upd-wrap"></div>${warnBox(p)}${tgOnly}
                ${body || emptyBox("sliders", "Нет настроек в приложении", p.has_tg_settings ? "Настройки этого плагина открываются в боте" : "У этого плагина нет настроек")}
                ${commands}`);
            $("pl-back").querySelector("svg").style.transform = "rotate(180deg)";
            $("pl-back").addEventListener("click", back);
        } else {
            paint(hero + `<div id="pl-shop-upd-wrap"></div>` + warnBox(p) + (p.page_first ? page + settings : settings + page) + commands);
        }

        const renderDetailUpd = () => {
            const w = $("pl-shop-upd-wrap");
            const u = pluginUpdates[p.uuid];
            if (!w || !u || !u.available) { if (w) w.innerHTML = ""; return; }
            const cl = (u.changelog && u.changelog[0]) ? u.changelog[0] : "Доступна новая версия в SqeyeShop";
            w.innerHTML = `<div class="banner upd-banner" style="margin-bottom:12px">
                <div class="ring">${icon("sparkle")}</div>
                <div class="grow"><div class="t">Доступно обновление v${esc(u.version)}</div><div class="s">${esc(cl)}</div></div>
                <button type="button" class="btn-sm primary" id="pl-shop-upd">${icon("refresh")}<span>Обновить до v${esc(u.version)}</span></button></div>`;
            const ub = $("pl-shop-upd");
            if (ub) ub.addEventListener("click", (e) => runApplyPluginUpdate(p.uuid, p.name, e.currentTarget));
        };
        renderDetailUpd();
        api("/api/plugins/updates").then((r) => {
            if (!alive() || !r) return;
            pluginUpdates = r.updates || {};
            renderDetailUpd();
        }).catch(() => {});

        $("pl-update").addEventListener("click", () => pickPyFile((f) => startInstall(f, p)));
        bindTgLinks($view);
        if ($("pl-restart")) $("pl-restart").addEventListener("click", () => {
            haptic("medium");
            const sh = openSheet(`<div class="detail" id="rs-box"></div>`);
            askRestart(sh.querySelector("#rs-box"), { name: p.name, version: pu.version });
        });
        loadBackups(p, alive);
        $("pl-delete").addEventListener("click", async () => {
            haptic("medium");
            const ok = await confirmDialog(`Удалить плагин «${p.name}»?\n\nФайл переместится в storage/plugin_backups — его можно вернуть. Настройки плагина сохранятся.`);
            if (!ok) return;
            const b = $("pl-delete");
            b.disabled = true;
            try {
                await api(`/api/plugins/${p.uuid}/delete`, { method: "POST", body: {} });
                notify("success");
                toast(`«${p.name}» удалён`);
                back();
            } catch (e) { b.disabled = false; toast(e.message, "err"); notify("error"); }
        });
        $("pl-enabled").addEventListener("change", async (e) => {
            await togglePlugin(p.uuid, e.target);
            const dot = $("pl-dot"), st = $("pl-state");
            if (dot) dot.classList.toggle("on", e.target.checked);
            if (st) st.textContent = desk ? (e.target.checked ? "Включён" : "Выключен") : (e.target.checked ? "Вкл" : "Выкл");
        });
        $view.querySelectorAll("[data-key]").forEach((el) => {
            el.addEventListener("change", async () => {
                const value = el.type === "checkbox" ? el.checked : el.value;
                try {
                    const r = await api(`/api/plugins/${p.uuid}/settings`, { method: "POST", body: { key: el.dataset.key, value } });
                    if (el.type === "checkbox") el.checked = r.value; else el.value = r.value;
                    haptic("light");
                    toast("Сохранено");
                } catch (e) {
                    toast(e.message, "err"); notify("error");
                    if (el.type === "checkbox") el.checked = !el.checked;
                }
            });
        });
        const frame = $("pl-frame");
        if (frame) {
            const fit = () => { try { frame.style.height = Math.max(120, frame.contentDocument.body.scrollHeight + 4) + "px"; } catch (e) {} };
            frame.addEventListener("load", () => {
                fit();
                try {
                    if (pluginFrameObs) { pluginFrameObs.disconnect(); pluginFrameObs = null; }
                    if (typeof ResizeObserver !== "undefined" && frame.contentDocument && frame.contentDocument.body) {
                        pluginFrameObs = new ResizeObserver(fit);
                        pluginFrameObs.observe(frame.contentDocument.body);
                    }
                } catch (e) {}
            });
        }
    }

    // ---------- Чаты ----------
    // Телефон: список чатов → переписка с шаблонами. Панель: список | переписка | карточка покупателя.
    const chatState = { list: null, unread: 0, sel: null, q: "" };
    let chatTimers = [];
    let activeConvTimer = null;
    let convSeq = 0;

    // Открыть переписку со страницы плагина (Plugin.openChat в plugin-sdk.js)
    function openChatFromPlugin(id, name) {
        id = Number(id);
        if (!Number.isSafeInteger(id) || id <= 0) return;
        haptic("light");
        const known = (chatState.list || []).find((x) => x.id === id);
        const chat = known || { id, name: String(name || "Чат") };
        if (isDesktop()) {
            chatState.sel = id;
            chatState.pending = chat;
            chatState.q = "";
            setTab("chats");
        } else {
            push({ type: "chat", id, name: chat.name, avatar: chat.avatar });
        }
    }
    const stopChatTimers = () => {
        chatTimers.forEach(clearInterval);
        chatTimers = [];
        if (activeConvTimer) { clearInterval(activeConvTimer); activeConvTimer = null; }
    };

    function chatAva(c) {
        let h = 0;
        for (const ch of String(c.name || "?")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const [a, b] = PALETTE[h % PALETTE.length];
        const img = c.avatar ? `<img src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer" decoding="async" onerror="this.remove()">` : "";
        return `<div class="buyer ava" style="background:linear-gradient(135deg,${a},${b})">${esc((c.name || "?")[0].toUpperCase())}${img}</div>`;
    }

    // Текст сообщения: экранируем, ссылки и номера заказов делаем кликабельными
    function chatText(t) {
        let h = esc(t || "");
        h = h.replace(/\bhttps?:\/\/[^\s<]+/g, (u) => `<a data-link="${u}">${u}</a>`);
        h = h.replace(/(^|[^\w/])#([A-Z0-9]{8})\b/g, (m, pre, id) => `${pre}<a data-link="https://funpay.com/orders/${id}/">#${id}</a>`);
        return h;
    }
    document.addEventListener("click", (e) => {
        const a = e.target.closest("[data-link]");
        if (!a || !a.closest(".chat-scroll, .buyer-card, .bc-orders")) return;
        e.preventDefault();
        openLink(a.dataset.link);
    });

    function bubbleHtml(m, prev) {
        if (m.system) return `<div class="msg-sys">${chatText(m.text)}</div>`;
        const grouped = prev && !prev.system && prev.mine === m.mine && prev.author === m.author;
        const meta = (m.badge ? `<span class="msg-badge">${esc(m.badge)}</span>` : "")
            + (m.bot ? `<span class="msg-badge">бот</span>` : "")
            + (m.time ? `<span title="${esc(m.time_full || "")}">${esc(m.time)}</span>` : "");
        const body = m.image
            ? `<a class="msg-img" data-link="${esc(m.image)}"><img src="${esc(m.image)}" alt="Изображение" referrerpolicy="no-referrer" loading="lazy" decoding="async" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'msg-img-fail',textContent:'Изображение — открыть'}))"></a>`
            : `<div class="msg-text">${chatText(m.text)}</div>`;
        return `<div class="msg ${m.mine ? "mine" : "their"}${grouped ? " grouped" : ""}">
            ${!m.mine && !grouped && m.author ? `<div class="msg-author">${esc(m.author)}</div>` : ""}
            <div class="bubble">${body}${meta ? `<div class="msg-meta">${meta}</div>` : ""}</div></div>`;
    }

    // Картинка для чата → base64. Большие картинки уменьшаем и пережимаем в JPEG:
    // сервер приложения принимает запрос до 1 МБ, а FunPay всё равно показывает картинку уменьшенной.
    async function imageToBase64(file) {
        const LIMIT = 700 * 1024, MAX_SIDE = 1920;
        const toB64 = (buf) => {
            const bytes = new Uint8Array(buf);
            let s = "";
            for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
            return btoa(s);
        };
        if (file.size <= LIMIT && file.type !== "image/webp") return toB64(await file.arrayBuffer());  // небольшие — как есть
        const url = URL.createObjectURL(file);
        try {
            const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("Не удалось открыть картинку")); i.src = url; });
            let w = img.naturalWidth, h = img.naturalHeight;
            const k = Math.min(1, MAX_SIDE / Math.max(w, h));
            w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
            for (const [scale, q] of [[1, .88], [1, .78], [.8, .75], [.6, .7], [.45, .65]]) {
                const c = document.createElement("canvas");
                c.width = Math.round(w * scale); c.height = Math.round(h * scale);
                const ctx = c.getContext("2d");
                ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);  // прозрачный фон PNG → белый, а не чёрный
                ctx.drawImage(img, 0, 0, c.width, c.height);
                const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
                if (blob && blob.size <= LIMIT) return toB64(await blob.arrayBuffer());
            }
            throw new Error("Картинка слишком большая — попробуйте другую");
        } finally { URL.revokeObjectURL(url); }
    }

    let chatTemplatesCache = null;
    function getTplInstant() { try { return localStorage.getItem("cp_tpl_instant") === "1"; } catch (e) { return false; } }
    function setTplInstant(v) { try { localStorage.setItem("cp_tpl_instant", v ? "1" : "0"); } catch (e) {} }
    async function fetchTemplates(force = false) {
        if (chatTemplatesCache && !force) return chatTemplatesCache;
        try { chatTemplatesCache = (await api("/api/chats/templates")).templates || []; }
        catch (e) { return chatTemplatesCache || []; }
        return chatTemplatesCache;
    }

    const composerHtml = () => `<div class="tpl-quick" hidden></div><div class="composer">
        <button class="icon-btn tpl-btn" title="Шаблоны ответов" aria-label="Шаблоны ответов">${icon("layers")}</button>
        <button class="icon-btn img-btn" title="Отправить картинку" aria-label="Отправить картинку">${icon("image")}</button>
        <input type="file" class="img-input" accept="image/jpeg,image/png,image/gif,image/webp" hidden>
        <textarea rows="1" maxlength="2000" placeholder="Сообщение…"></textarea>
        <button class="send" title="Отправить" aria-label="Отправить">${icon("send")}</button></div>`;

    function setChatBadge(n) {
        chatState.unread = n;
        const a = $("nav-chats"); if (a) a.textContent = n || "";
        const b = $("tb-chats"); if (b) { b.textContent = n > 99 ? "99+" : n; b.classList.toggle("show", n > 0); }
    }
    async function loadChats() {
        const d = await api("/api/chats");
        chatState.list = d.chats;
        chatState.waiting = d.waiting || 0;
        setChatBadge(d.unread);
        return d;
    }
    function markListRead(id) {
        const c = chatState.list && chatState.list.find((x) => x.id === id);
        if (c && c.unread) { c.unread = false; setChatBadge(Math.max(0, chatState.unread - 1)); }
    }
    // ---------- живое обновление ----------
    // Сервер считает, что изменилось (новый заказ, смена статуса, баланс, отзыв, выдача товара). Раз в 4 секунды
    // спрашиваем лёгкие счётчики и тихо перерисовываем открытый экран без ручного нажатия «Обновить».
    const PULSE_KEYS = { home: ["orders", "lots", "reviews", "stock", "balance", "chats"], orders: ["orders"], lots: ["lots"], reviews: ["reviews"],
                         buyers: ["orders"], stats: ["orders"], stock: ["stock"] };
    const SOFT_EVERY = { home: 30000, orders: 30000, lots: 120000 };   // ключевые экраны освежаются сами
    let pulseV = null, pulseBusy = false, lastSoft = Date.now(), softPending = false;
    function canSoftRefresh() {
        if (sheetOpen || document.querySelector(".sheet")) return false;
        const a = document.activeElement;
        if (a && a !== document.body && $view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;   // человек печатает
        const sel = window.getSelection && window.getSelection();
        if (sel && String(sel).length) return false;   // выделяет текст
        return true;
    }
    function softRefresh() {
        if (!canSoftRefresh()) { softPending = true; return; }
        softPending = false;
        lastSoft = Date.now();
        quiet = { id: renderId + 1, y: window.scrollY, first: true };
        render(false, true);
    }
    // ---------- Интерактивные звуки интерфейса и браузерные уведомления ----------
    const getSoundOn = () => { try { return localStorage.getItem("cp_sound") !== "0"; } catch (e) { return true; } };
    const setSoundOn = (v) => { try { localStorage.setItem("cp_sound", v ? "1" : "0"); } catch (e) {} };
    const getUiSoundOn = () => { try { return localStorage.getItem("cp_ui_sound") !== "0"; } catch (e) { return true; } };
    const setUiSoundOn = (v) => { try { localStorage.setItem("cp_ui_sound", v ? "1" : "0"); } catch (e) {} };
    const getTypeSoundOn = () => { try { return localStorage.getItem("cp_type_sound") !== "0"; } catch (e) { return true; } };
    const setTypeSoundOn = (v) => { try { localStorage.setItem("cp_type_sound", v ? "1" : "0"); } catch (e) {} };
    const getSoundVol = () => { try { const v = localStorage.getItem("cp_sound_vol"); return (v === "soft" || v === "loud") ? v : "mid"; } catch (e) { return "mid"; } };
    const setSoundVol = (v) => { try { localStorage.setItem("cp_sound_vol", v); } catch (e) {} };
    const getPushOn = () => { try { return localStorage.getItem("cp_push") === "1"; } catch (e) { return false; } };
    const setPushOn = (v) => { try { localStorage.setItem("cp_push", v ? "1" : "0"); } catch (e) {} };
    const volScale = () => ({ soft: 0.55, mid: 1.0, loud: 1.55 }[getSoundVol()] || 1.0);
    let audioCtx = null;
    function getAudio() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
        return audioCtx;
    }
    function playAlertSound(kind = "order") {
        try {
            const ctx = getAudio();
            if (!ctx) return;
            const now = ctx.currentTime, v = 0.105 * volScale();
            const notes = kind === "order"
                ? [[880, 0, 0.14], [1108.73, 0.085, 0.18], [1318.51, 0.17, 0.28]]
                : [[783.99, 0, 0.13], [1046.5, 0.095, 0.22]];
            for (const [freq, off, dur] of notes) {
                const osc = ctx.createOscillator(), gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.setValueAtTime(freq, now + off);
                gain.gain.setValueAtTime(0.0001, now + off);
                gain.gain.exponentialRampToValueAtTime(v, now + off + 0.018);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + off + dur);
                osc.connect(gain); gain.connect(ctx.destination);
                osc.start(now + off); osc.stop(now + off + dur + 0.03);
            }
        } catch (e) {}
    }
    let lastTypeSfx = 0;
    function playUiSound(kind, force = false) {
        try {
            if (!force) {
                if (kind === "type") { if (!getUiSoundOn() || !getTypeSoundOn()) return; }
                else if (!getUiSoundOn()) return;
            }
            if (kind === "type") {
                const nowMs = performance.now();
                if (nowMs - lastTypeSfx < 38) return;
                lastTypeSfx = nowMs;
            }
            const ctx = getAudio();
            if (!ctx) return;
            const now = ctx.currentTime, mul = volScale();
            const glide = (f0, f1, dur, vol, type = "sine", off = 0) => {
                const osc = ctx.createOscillator(), g = ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(f0, now + off);
                if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, now + off + dur);
                g.gain.setValueAtTime(0.0001, now + off);
                g.gain.exponentialRampToValueAtTime(Math.min(0.22, vol * mul), now + off + Math.min(0.012, dur * 0.3));
                g.gain.exponentialRampToValueAtTime(0.0001, now + off + dur);
                osc.connect(g); g.connect(ctx.destination);
                osc.start(now + off); osc.stop(now + off + dur + 0.02);
            };
            if (kind === "toggleOn") {
                glide(460, 780, 0.068, 0.075, "sine");
                glide(920, 1180, 0.05, 0.028, "triangle", 0.025);
            } else if (kind === "toggleOff") {
                glide(560, 330, 0.068, 0.068, "sine");
            } else if (kind === "send") {
                glide(440, 940, 0.085, 0.075, "sine");
                glide(880, 1320, 0.085, 0.04, "sine", 0.045);
            } else if (kind === "type") {
                const f = 780 + Math.random() * 170;
                glide(f, f * 0.72, 0.022, 0.028, "triangle");
            } else if (kind === "tap") {
                glide(620, 740, 0.032, 0.036, "sine");
            } else if (kind === "open") {
                glide(540, 760, 0.055, 0.05, "sine");
                glide(760, 1020, 0.065, 0.038, "sine", 0.035);
            } else if (kind === "err") {
                glide(270, 200, 0.09, 0.065, "triangle");
            }
        } catch (e) {}
    }
    // Глобальная тактильная озвучка: тумблеры, печать, кнопки/вкладки
    document.addEventListener("change", (e) => {
        const el = e.target;
        if (el && el.tagName === "INPUT" && el.type === "checkbox") {
            playUiSound(el.checked ? "toggleOn" : "toggleOff");
        }
    }, true);
    document.addEventListener("input", (e) => {
        const el = e.target;
        if (!el) return;
        const isText = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !/^(checkbox|radio|range|color|file|date|time)$/i.test(el.type || ""));
        if (isText) playUiSound("type");
    }, true);
    document.addEventListener("click", (e) => {
        const btn = e.target && e.target.closest("[data-tab], .chip, .segmented button, .set-tab, .btn, .btn-sm, .aero-btn, .preset-card, .icon-btn, .tpl-chip, .tpl-mode");
        if (!btn || btn.closest(".switch") || btn.id === "al-test-ord" || btn.id === "al-test-chat" || btn.id === "al-test-send" || btn.id === "al-test-tog" || btn.id === "al-test-type") return;
        playUiSound("tap");
    }, true);

    const lastAlertAt = { order: 0, chat: 0 };
    function triggerClientAlert(kind, title, body, tab) {
        const now = Date.now();
        if (now - (lastAlertAt[kind] || 0) < 4000) return;
        lastAlertAt[kind] = now;
        if (getSoundOn()) playAlertSound(kind);
        if (getPushOn() && typeof Notification !== "undefined" && Notification.permission === "granted") {
            try {
                const n = new Notification(title, { body, icon: "/static/logo.svg", tag: `cp-${kind}` });
                n.onclick = () => { window.focus(); if (tab) setTab(tab); n.close(); };
            } catch (e) {}
        }
    }
    function openAlertSettings(onUpdated) {
        haptic();
        const hasNotif = typeof Notification !== "undefined";
        const perm = hasNotif ? Notification.permission : "unsupported";
        const permNote = perm === "granted" ? "Разрешение выдано браузером"
            : perm === "denied" ? "Заблокировано в настройках браузера — разрешите для этого сайта"
            : perm === "unsupported" ? "Ваш браузер или Telegram WebView не поддерживает системные push-уведомления"
            : "При включении браузер попросит разрешение";
        const curVol = getSoundVol();
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("bell")}</div>
                <div style="flex:1;min-width:0"><div class="title">Звуки и уведомления</div><div class="sub">Интерактивные звуки интерфейса и сигналы о новых заказах</div></div></div>
            <div class="list" style="margin-bottom:12px">
                <div class="item no-icon"><div class="body"><div class="t">Интерактивные звуки интерфейса</div><div class="s">Тумблеры вкл/выкл, отправка сообщений, переключение вкладок</div></div>${sw('id="al-ui"', getUiSoundOn())}</div>
                <div class="item no-icon"><div class="body"><div class="t">Звук при печати текста</div><div class="s">Мягкий тактильный отклик клавиш в чатах и поиске</div></div>${sw('id="al-type"', getTypeSoundOn())}</div>
                <div class="field"><label>Громкость звуков</label>
                    <div class="segmented" id="al-vol">${[["soft", "Тихо"], ["mid", "Средне"], ["loud", "Ярко"]].map(([k, l]) => `<button type="button" data-vol="${k}" class="${curVol === k ? "active" : ""}">${l}</button>`).join("")}</div>
                </div>
            </div>
            <div class="list" style="margin-bottom:12px">
                <div class="item no-icon"><div class="body"><div class="t">Звук новых заказов и чатов</div><div class="s">Мелодичный сигнал при новом заказе или сообщении</div></div>${sw('id="al-sound"', getSoundOn())}</div>
                <div class="item no-icon"><div class="body"><div class="t">Уведомления в браузере</div><div class="s" id="al-perm">${esc(permNote)}</div></div>${sw('id="al-push"', getPushOn() && perm === "granted")}</div>
            </div>
            <div class="al-test-row">
                <button type="button" class="btn-sm" id="al-test-ord">${icon("box")}<span>Заказ</span></button>
                <button type="button" class="btn-sm" id="al-test-send">${icon("send")}<span>Отправка</span></button>
                <button type="button" class="btn-sm" id="al-test-tog">${icon("sparkle")}<span>Тумблер</span></button>
                <button type="button" class="btn-sm" id="al-test-type">${icon("chat")}<span>Печать</span></button>
            </div>
        </div>`);
        sh.querySelector("#al-ui").addEventListener("change", (e) => {
            setUiSoundOn(e.target.checked);
            toast(e.target.checked ? "Звуки интерфейса включены" : "Звуки интерфейса выключены");
            onUpdated && onUpdated();
        });
        sh.querySelector("#al-type").addEventListener("change", (e) => {
            setTypeSoundOn(e.target.checked);
            if (e.target.checked) playUiSound("type", true);
            toast(e.target.checked ? "Звук печати включён" : "Звук печати выключен");
            onUpdated && onUpdated();
        });
        sh.querySelectorAll("[data-vol]").forEach((b) => b.addEventListener("click", () => {
            setSoundVol(b.dataset.vol);
            sh.querySelectorAll("[data-vol]").forEach((x) => x.classList.toggle("active", x === b));
            playUiSound("toggleOn", true);
        }));
        sh.querySelector("#al-sound").addEventListener("change", (e) => {
            setSoundOn(e.target.checked);
            if (e.target.checked) playAlertSound("order");
            toast(e.target.checked ? "Звук уведомлений включён" : "Звук уведомлений выключен");
            onUpdated && onUpdated();
        });
        sh.querySelector("#al-push").addEventListener("change", async (e) => {
            const inp = e.target;
            if (!inp.checked) { setPushOn(false); toast("Уведомления браузера выключены"); onUpdated && onUpdated(); return; }
            if (!hasNotif) { inp.checked = false; toast("Браузер не поддерживает системные уведомления", "err"); return; }
            try {
                const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
                if (p === "granted") {
                    setPushOn(true);
                    sh.querySelector("#al-perm").textContent = "Разрешение выдано браузером";
                    new Notification("Cardinal+", { body: "Уведомления подключены — вы не пропустите новые заказы и чаты.", icon: "/static/logo.svg" });
                    toast("Уведомления браузера включены");
                } else {
                    inp.checked = false;
                    setPushOn(false);
                    toast("Нет разрешения на уведомления в браузере", "err");
                }
            } catch (err) { inp.checked = false; setPushOn(false); toast("Не удалось запросить разрешение", "err"); }
            onUpdated && onUpdated();
        });
        sh.querySelector("#al-test-ord").addEventListener("click", () => { playAlertSound("order"); haptic("light"); });
        sh.querySelector("#al-test-send").addEventListener("click", () => { playUiSound("send", true); haptic("light"); });
        sh.querySelector("#al-test-tog").addEventListener("click", () => { playUiSound("toggleOn", true); setTimeout(() => playUiSound("toggleOff", true), 260); haptic("light"); });
        sh.querySelector("#al-test-type").addEventListener("click", () => { for (let i = 0; i < 4; i++) setTimeout(() => { lastTypeSfx = 0; playUiSound("type", true); }, i * 75); haptic("light"); });
    }

    // ---------- Быстрый поиск Ctrl+K (Command Palette) ----------
    let cmdkOpen = false;
    let cmdkPlugins = null;
    function closeCommandPalette() {
        const el = document.getElementById("cmdk-root");
        if (el) el.remove();
        cmdkOpen = false;
    }
    function openCommandPalette() {
        if (!booted) return;
        if (cmdkOpen) { closeCommandPalette(); return; }
        cmdkOpen = true;
        playUiSound("open");
        const wrap = document.createElement("div");
        wrap.id = "cmdk-root";
        wrap.className = "cmdk-bd";
        wrap.innerHTML = `<div class="cmdk-box" role="dialog" aria-label="Быстрый поиск">
            <div class="cmdk-in-row">
                ${icon("search")}
                <input id="cmdk-in" type="search" placeholder="Перейти к разделу, чату, плагину или действию…" autocomplete="off" spellcheck="false">
                <kbd class="kbd-hint">Esc</kbd>
            </div>
            <div class="cmdk-list" id="cmdk-list"></div>
            <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> выбор</span><span><kbd>Enter</kbd> открыть</span><span><kbd>Esc</kbd> закрыть</span></div>
        </div>`;
        document.body.append(wrap);
        const inp = wrap.querySelector("#cmdk-in");
        const listEl = wrap.querySelector("#cmdk-list");
        let items = [];
        let activeIdx = 0;

        const baseNav = [
            { group: "Разделы", title: "Главная (Дашборд)", sub: "Баланс, выручка, автоматизация", ic: "home", tint: "blue", kw: "главная дашборд home баланс", run: () => setTab("home") },
            { group: "Разделы", title: "Заказы", sub: "Список, фильтры, выгрузка CSV", ic: "box", tint: "amber", kw: "заказы orders csv", run: () => setTab("orders") },
            { group: "Разделы", title: "Чаты", sub: "Переписки и быстрые шаблоны", ic: "chat", tint: "blue", kw: "чаты сообщения chats", run: () => setTab("chats") },
            { group: "Разделы", title: "Лоты", sub: "Управление ценами и категориями", ic: "tag", tint: "violet", kw: "лоты цены lots", run: () => setTab("lots") },
            { group: "Разделы", title: "Склад автовыдачи", sub: "Файлы с товарами", ic: "inbox", tint: "teal", kw: "склад автовыдача stock", run: () => isDesktop() ? setTab("stock") : push({ type: "stock" }) },
            { group: "Разделы", title: "Статистика продаж", sub: "Графики, сравнение периодов, прибыль", ic: "chart", tint: "green", kw: "статистика графики прибыль stats", run: () => isDesktop() ? setTab("stats") : push({ type: "stats" }) },
            { group: "Разделы", title: "Отзывы", sub: "Оценки и ответы покупателям", ic: "star", tint: "amber", kw: "отзывы reviews", run: () => isDesktop() ? setTab("reviews") : push({ type: "reviews" }) },
            { group: "Разделы", title: "Покупатели", sub: "База клиентов и заметки", ic: "users", tint: "blue", kw: "покупатели клиенты buyers", run: () => isDesktop() ? setTab("buyers") : push({ type: "buyers" }) },
            { group: "Разделы", title: "Плагины", sub: "Управление и установка .py", ic: "puzzle", tint: "violet", kw: "плагины plugins", run: () => setTab("plugins") },
            { group: "Разделы", title: "Настройки", sub: "Автоматизация, уведомления, персонализация", ic: "sliders", tint: "gray", kw: "настройки settings", run: () => setTab("settings") },
            { group: "Инструменты", title: "Режим «Отошёл / Отпуск» (AFK)", sub: state.afk && state.afk.active ? `Активен (${state.afk.return_label})` : "Временный автоответ на время отсутствия", ic: "pause", tint: "amber", kw: "отошёл отпуск afk пауза автоответ", run: () => openAfkSheet() },
            { group: "Инструменты", title: "Напоминания по чатам и заказам", sub: `Активных: ${loadReminders().filter((r) => !r.done).length}`, ic: "clock", tint: "blue", kw: "напоминания таймер будильник reminders", run: () => openRemindersListSheet() },
            { group: "Инструменты", title: "Здоровье системы (System Doctor)", sub: "Пинг FunPay / Telegram, туннель, CPU и RAM", ic: "shield", tint: "green", kw: "здоровье диагностика пинг cpu ram doctor system", run: () => openDoctorSheet() },
            { group: "Инструменты", title: "Живые логи Cardinal", sub: "Поток логов с фильтром ошибок и поиском", ic: "file", tint: "red", kw: "логи консоль ошибки logs debug", run: () => push({ type: "logs" }) },
            { group: "Инструменты", title: "Журнал действий", sub: "История изменений в приложении", ic: "history", tint: "gray", kw: "журнал аудит audit", run: () => push({ type: "audit" }) },
            { group: "Инструменты", title: "Чёрный список", sub: "Заблокированные покупатели", ic: "ban", tint: "red", kw: "чс чёрный список blacklist", run: () => push({ type: "blacklist" }) },
            { group: "Инструменты", title: "Расписание лотов", sub: "Включение и выключение по времени", ic: "clock", tint: "blue", kw: "расписание schedule", run: () => push({ type: "schedule" }) },
        ];
        const quickActions = [
            { group: "Быстрые действия", title: "Обновить текущий экран", sub: "Загрузить свежие данные с FunPay", ic: "refresh", tint: "blue", kw: "обновить refresh перезагрузить", run: () => render(true) },
            { group: "Быстрые действия", title: root.dataset.theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему", sub: "Быстрое переключение оформления", ic: "sparkle", tint: "amber", kw: "тема светлая тёмная dark light theme", run: () => { const nxt = root.dataset.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("cp_theme", nxt); } catch (e) {} applyTheme(); toast(nxt === "dark" ? "Тёмная тема" : "Светлая тема"); } },
            { group: "Быстрые действия", title: "Звук и уведомления в браузере", sub: `${getSoundOn() ? "Звук вкл" : "Звук выкл"} · ${getPushOn() ? "Push вкл" : "Push выкл"}`, ic: "bell", tint: "blue", kw: "звук уведомления push sound bell", run: () => openAlertSettings() },
            { group: "Быстрые действия", title: "Стиль: Aero Синий", sub: "Минималистичный Frutiger Aero", ic: "sparkle", tint: "blue", kw: "стиль aero синий дизайн", run: () => { setDesign("aero"); toast("Стиль: Aero Синий"); } },
            { group: "Быстрые действия", title: "Стиль: Aero Cardinal", sub: "Фирменная красно-чёрная палитра", ic: "sparkle", tint: "red", kw: "стиль aero cardinal красный дизайн", run: () => { setDesign("aero-red"); toast("Стиль: Aero Cardinal"); } },
            { group: "Быстрые действия", title: "Стиль: Классика Cardinal", sub: "Прежний дизайн интерфейса", ic: "sparkle", tint: "gray", kw: "стиль классика старый дизайн classic", run: () => { setDesign("classic"); toast("Стиль: Классика"); } },
            { group: "Быстрые действия", title: "Резервная копия настроек", sub: "Сохранить или восстановить Cardinal", ic: "shield", tint: "green", kw: "бэкап резервная копия backup", run: () => backupSheet() },
            { group: "Быстрые действия", title: "Проверить обновление Cardinal Plus", sub: "Сверить версию с GitHub Releases", ic: "refresh", tint: "brand", kw: "обновление версия update github", run: () => updateSheet() },
        ];

        const buildItems = (rawQ) => {
            const q = rawQ.trim().toLowerCase();
            const out = [];
            const match = (it) => !q || `${it.title} ${it.sub || ""} ${it.kw || ""}`.toLowerCase().includes(q);
            for (const it of [...baseNav, ...quickActions]) if (match(it)) out.push(it);
            for (const c of (chatState.list || []).slice(0, 40)) {
                const it = {
                    group: "Чаты",
                    title: c.name,
                    sub: c.last_text || "Открыть переписку",
                    ic: "chat",
                    tint: c.unread ? "brand" : "blue",
                    kw: `${c.name} ${c.last_text || ""}`,
                    run: () => openChatFromPlugin(c.id, c.name),
                };
                if (q && match(it)) out.push(it);
            }
            for (const p of (cmdkPlugins || [])) {
                const it = {
                    group: "Плагины",
                    title: p.name,
                    sub: `v${p.version || "?"}${p.enabled ? " · включён" : " · выключен"}`,
                    ic: "puzzle",
                    tint: p.enabled ? "violet" : "gray",
                    kw: `${p.name} ${p.description || ""} ${Object.keys(p.commands || {}).join(" ")}`,
                    run: () => push({ type: "plugin", uuid: p.uuid }),
                };
                if (q && match(it)) out.push(it);
            }
            if (q.length >= 2) {
                out.push({
                    group: "Поиск",
                    title: `Найти заказ «${rawQ.trim()}»`,
                    sub: "Перейти в «Заказы» с этим фильтром",
                    ic: "search",
                    tint: "amber",
                    run: () => { ordersQuery = rawQ.trim(); if (currentTab === "orders" && !stack.length) render(); else setTab("orders"); },
                });
            }
            return out.slice(0, 18);
        };

        const renderList = () => {
            items = buildItems(inp.value);
            if (activeIdx >= items.length) activeIdx = Math.max(0, items.length - 1);
            if (!items.length) {
                listEl.innerHTML = `<div class="cmdk-empty">Ничего не нашлось — попробуйте другое слово</div>`;
                return;
            }
            let lastG = "";
            listEl.innerHTML = items.map((it, idx) => {
                const g = it.group !== lastG ? `<div class="cmdk-grp">${esc(it.group)}</div>` : "";
                lastG = it.group;
                return `${g}<button type="button" class="cmdk-item ${idx === activeIdx ? "act" : ""}" data-ci="${idx}">
                    <span class="ic tint-${it.tint || "blue"}">${icon(it.ic || "sparkle")}</span>
                    <span class="cmdk-b"><span class="cmdk-t">${esc(it.title)}</span><span class="cmdk-s">${esc(it.sub || "")}</span></span>
                </button>`;
            }).join("");
            listEl.querySelectorAll("[data-ci]").forEach((b) => {
                b.addEventListener("mouseenter", () => {
                    activeIdx = +b.dataset.ci;
                    listEl.querySelectorAll(".cmdk-item").forEach((n) => n.classList.toggle("act", +n.dataset.ci === activeIdx));
                });
                b.addEventListener("click", () => runIdx(+b.dataset.ci));
            });
        };

        const runIdx = (idx) => {
            const it = items[idx];
            if (!it) return;
            haptic("light");
            closeCommandPalette();
            it.run();
        };

        inp.addEventListener("input", () => { activeIdx = 0; renderList(); });
        inp.addEventListener("keydown", (e) => {
            if (e.key === "Escape") { e.preventDefault(); closeCommandPalette(); return; }
            if (e.key === "ArrowDown") { e.preventDefault(); if (items.length) { activeIdx = (activeIdx + 1) % items.length; renderList(); listEl.querySelector(".cmdk-item.act")?.scrollIntoView({ block: "nearest" }); } return; }
            if (e.key === "ArrowUp") { e.preventDefault(); if (items.length) { activeIdx = (activeIdx - 1 + items.length) % items.length; renderList(); listEl.querySelector(".cmdk-item.act")?.scrollIntoView({ block: "nearest" }); } return; }
            if (e.key === "Enter") { e.preventDefault(); runIdx(activeIdx); }
        });
        wrap.addEventListener("click", (e) => { if (e.target === wrap) closeCommandPalette(); });
        renderList();
        setTimeout(() => inp.focus(), 20);
        if (!cmdkPlugins) {
            api("/api/plugins").then((r) => { cmdkPlugins = r.plugins || []; if (cmdkOpen && inp.value.trim()) renderList(); }).catch(() => {});
        }
    }
    window.addEventListener("keydown", (e) => {
        const isK = e.code === "KeyK" || /^[kл]$/i.test(String(e.key || ""));
        if ((e.ctrlKey || e.metaKey) && !e.altKey && isK) {
            e.preventDefault();
            e.stopPropagation();
            openCommandPalette();
            return;
        }
        if (e.key === "Escape" && cmdkOpen) {
            e.preventDefault();
            e.stopPropagation();
            closeCommandPalette();
            return;
        }
        // Клавиша «/» вне полей ввода — альтернатива Ctrl+K (на случай, если Telegram перехватывает Ctrl+K)
        if (!cmdkOpen && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "/" || e.code === "Slash")) {
            const a = document.activeElement;
            if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
                e.preventDefault();
                openCommandPalette();
            }
        }
    }, true);

    async function pollPulse(forceSoft = false) {
        if (!booted || document.hidden || pulseBusy) return;
        pulseBusy = true;
        let d;
        try { d = await api("/api/pulse"); } catch (e) { pulseBusy = false; return; }
        pulseBusy = false;
        const old = pulseV;
        pulseV = d.v;
        if (old && d.v) {
            if (d.v.orders > old.orders) triggerClientAlert("order", "Новый заказ на FunPay", "Поступил новый заказ — нажмите, чтобы открыть", "orders");
            else if (d.v.chats > old.chats) triggerClientAlert("chat", "Новое сообщение в чате", "Покупатель написал в чат на FunPay", "chats");
        }
        const scr = stack.length ? stack[stack.length - 1].type : currentTab;
        if (old && d.v.chats !== old.chats && scr !== "chats" && scr !== "chat") loadChats().catch(() => {});
        if (old && d.v.raise !== old.raise && scr === "lots") refreshRaiseTimersQuietly();
        if (scr === "lots" && (lotsSel || (lotsData && lotsData.syncing))) return;   // идёт выбор лотов галочками или фоновая синхронизация — не мешаем
        const keys = PULSE_KEYS[scr];
        if (!keys) return;
        const changed = old && keys.some((k) => d.v[k] !== old[k]);
        const due = SOFT_EVERY[scr] && Date.now() - lastSoft > SOFT_EVERY[scr];
        if (changed || due || softPending || (forceSoft && (scr === "home" || scr === "orders"))) softRefresh();
    }
    setInterval(() => { if (navigator.onLine !== false) pollPulse(false); }, 4000);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && booted) {
            pollPulse(true);
            const scr = stack.length ? stack[stack.length - 1].type : currentTab;
            if (scr !== "chats" && scr !== "chat") loadChats().catch(() => {});
        }
    });
    // каждый обычный переход — тоже «свежо»
    document.addEventListener("click", (e) => { if (e.target.closest("[data-tab]")) lastSoft = Date.now(); }, true);

    // Счётчик непрочитанных обновляется и когда открыт другой раздел
    setInterval(() => {
        if (!booted || document.hidden || navigator.onLine === false) return;
        const scr = stack.length ? stack[stack.length - 1].type : currentTab;
        if (scr !== "chats" && scr !== "chat") loadChats().catch(() => {});
    }, 15000);

    const chatHasOrder = (c) => !!(c && (c.paid_order || c.has_order || /#[A-Z0-9]{8}\b/.test(c.last_text || "")));
    function filteredChats() {
        const q = chatState.q.trim().toLowerCase();
        const f = chatState.filter || "all";
        const list = (chatState.list || []).filter((c) => {
            if (f === "unread" && !c.unread) return false;
            if (f === "order" && !chatHasOrder(c)) return false;
            if (f === "waiting" && c.waiting == null) return false;
            if (q && !(c.name.toLowerCase().includes(q) || (c.last_text || "").toLowerCase().includes(q))) return false;
            return true;
        });
        return list;
    }
    function chatFilterChipsHtml() {
        const all = chatState.list || [];
        const f = chatState.filter || "all";
        const unreadN = all.filter((c) => c.unread).length;
        const orderN = all.filter(chatHasOrder).length;
        const waitN = all.filter((c) => c.waiting != null).length;
        const items = [
            ["all", "Все", all.length],
            ["unread", "Непрочитанные", unreadN],
            ["order", "С заказом", orderN],
            ...(waitN ? [["waiting", "Ждут", waitN]] : []),
        ];
        return `<div class="chips ch-chips">${items.map(([k, l, n]) => `<button type="button" class="chip ${f === k ? "active" : ""}" data-chf="${k}">${l}<span class="n">${n}</span></button>`).join("")}</div>`;
    }
    const chatItemHtml = (c) => `
        <div class="item clickable chat-item${c.unread ? " unread" : ""}${chatState.sel === c.id && isDesktop() ? " sel" : ""}" data-chat="${c.id}" role="button">
            ${chatAva(c)}
            <div class="body"><div class="t"><span class="txt">${esc(c.name)}</span>${c.paid_order ? `<span class="badge paid plain">Заказ</span>` : c.has_order ? `<span class="badge ui plain">Заказ</span>` : ""}${c.blacklisted ? `<span class="badge refunded plain">ЧС</span>` : ""}${c.waiting != null ? `<span class="badge paid plain wait-b" title="Покупатель ждёт вашего ответа">${icon("clock")}${waitLabel(c.waiting)}</span>` : ""}</div>
                <div class="s">${c.last_by_bot ? "Бот: " : ""}${esc(c.last_text || "")}</div></div>
            <div class="right"><div class="chat-time">${esc(c.time || "")}</div>${c.unread ? `<span class="dot"></span>` : ""}</div>
        </div>`;
    const noChatsHtml = () => chatState.q || (chatState.filter && chatState.filter !== "all")
        ? `<div class="empty-sm">По выбранному фильтру чатов не нашлось</div>`
        : emptyBox("chat", "Чатов пока нет", "Здесь появятся переписки с покупателями");

    /** Переписка: загрузка, опрос новых сообщений, отправка, шаблоны. */
    function mountConversation(box, chat, alive, onInfo) {
        const scroll = box.querySelector(".chat-scroll");
        const input = box.querySelector(".composer textarea");
        const sendBtn = box.querySelector(".composer .send");
        let lastId = 0, name = chat.name || "", busy = false;
        const msgs = [];
        const nearBottom = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 90;
        const toBottom = () => { scroll.scrollTop = scroll.scrollHeight; };

        function append(list, force) {
            const fresh = list.filter((m) => !msgs.some((x) => x.id === m.id));
            if (!fresh.length) return;
            const stick = force || nearBottom();
            let html = "", prev = msgs[msgs.length - 1];
            for (const m of fresh) { html += bubbleHtml(m, prev); prev = m; msgs.push(m); lastId = Math.max(lastId, m.id); }
            const empty = scroll.querySelector(".chat-empty"); if (empty) empty.remove();
            scroll.insertAdjacentHTML("beforeend", html);
            scroll.querySelectorAll(".msg-img img").forEach((img) => { if (!img.dataset.b) { img.dataset.b = 1; img.addEventListener("load", () => stick && toBottom(), { once: true }); } });
            if (stick) toBottom();
        }
        async function load() {
            try {
                const r = await api(`/api/chats/${chat.id}?read=1`);
                if (!alive()) return;
                name = r.chat.name || name;
                onInfo && onInfo(r.chat);
                scroll.innerHTML = r.messages.length ? "" : `<div class="chat-empty">Сообщений пока нет</div>`;
                append(r.messages, true);
                lastId = Math.max(lastId, r.last_id || 0);
                markListRead(chat.id);
            } catch (e) { if (alive()) scroll.innerHTML = errorBox(e); }
        }
        async function poll() {
            if (!alive() || document.hidden || busy) return;
            busy = true;
            try {
                const r = await api(`/api/chats/${chat.id}?since=${lastId}&read=1`);
                if (alive() && r.messages.length) { append(r.messages); markListRead(chat.id); }
            } catch (e) {} finally { busy = false; }
        }
        const autosize = () => {
            input.style.height = "auto";
            input.style.height = Math.min(140, input.scrollHeight + 2) + "px";
            input.style.overflowY = input.scrollHeight > 140 ? "auto" : "hidden";
        };
        async function send() {
            const text = input.value.trim();
            if (!text || sendBtn.disabled) return;
            sendBtn.disabled = true;
            haptic("light");
            try {
                const r = await api(`/api/chats/${chat.id}/send`, { method: "POST", body: { text } });
                playUiSound("send");
                input.value = ""; autosize();
                append(r.messages, true);
                if (!r.messages.length) setTimeout(poll, 1500);
            } catch (e) { toast(e.message, "err"); notify("error"); }
            finally { sendBtn.disabled = false; if (isDesktop()) input.focus(); }
        }
        input.addEventListener("input", autosize);
        input.addEventListener("keydown", (e) => {
            // В Панели Enter отправляет, Shift+Enter — новая строка. На телефоне Enter — всегда новая строка.
            if (e.key === "Enter" && !e.shiftKey && isDesktop()) { e.preventDefault(); send(); }
        });
        sendBtn.addEventListener("click", send);
        const quickBox = box.querySelector(".tpl-quick");
        const applyTpl = (raw) => {
            const text = String(raw || "").replace(/\$username/g, name || "").trim();
            if (!text) return;
            if (getTplInstant()) {
                input.value = text;
                autosize();
                send();
            } else {
                input.value = input.value.trim() ? `${input.value.trim()} ${text}` : text;
                autosize();
                input.focus();
            }
        };
        const renderQuickTemplates = (items) => {
            if (!quickBox || !alive()) return;
            const instant = getTplInstant();
            quickBox.hidden = false;
            const chips = (items || []).map((t, i) => {
                const short = t.replace(/\s+/g, " ").trim();
                const label = short.length > 34 ? short.slice(0, 33) + "…" : short;
                return `<button type="button" class="tpl-chip" data-qtpl="${i}" title="${esc(t)}">${esc(label)}</button>`;
            }).join("");
            quickBox.innerHTML = (items && items.length
                ? `<button type="button" class="tpl-mode ${instant ? "on" : ""}" id="tpl-instant" title="${instant ? "Нажатие сразу отправляет шаблон" : "Нажатие вставляет текст в поле ввода"}">${icon("sparkle")}<span>${instant ? "В 1 клик" : "Вставка"}</span></button>${chips}`
                : `<span class="tpl-empty-h">Нет быстрых шаблонов</span>`)
                + `<button type="button" class="tpl-chip add" data-tpl-manage>+ Шаблон</button>`;
            const modeBtn = quickBox.querySelector("#tpl-instant");
            if (modeBtn) modeBtn.addEventListener("click", () => {
                const next = !getTplInstant();
                setTplInstant(next);
                haptic("light");
                toast(next ? "Шаблоны отправляются в 1 клик" : "Шаблоны вставляются в поле ввода");
                renderQuickTemplates(chatTemplatesCache || items);
            });
            quickBox.querySelectorAll("[data-qtpl]").forEach((b) => b.addEventListener("click", () => {
                haptic("light");
                applyTpl((chatTemplatesCache || items)[+b.dataset.qtpl]);
            }));
            const mgr = quickBox.querySelector("[data-tpl-manage]");
            if (mgr) mgr.addEventListener("click", () => openTemplates(name, (text) => {
                input.value = input.value.trim() ? `${input.value.trim()} ${text}` : text;
                autosize(); input.focus();
            }, renderQuickTemplates));
        };
        fetchTemplates().then(renderQuickTemplates);
        box.querySelector(".tpl-btn").addEventListener("click", () => openTemplates(name, (text) => {
            input.value = input.value.trim() ? `${input.value.trim()} ${text}` : text;
            autosize(); input.focus();
        }, renderQuickTemplates));

        // ----- картинки: кнопка; в Панели ещё Ctrl+V и перетаскивание -----
        const fileInput = box.querySelector(".img-input");
        box.querySelector(".img-btn").addEventListener("click", () => { haptic("light"); fileInput.click(); });
        fileInput.addEventListener("change", () => { const f = fileInput.files[0]; fileInput.value = ""; if (f) previewImage(f); });
        function previewImage(file) {
            if (!/^image\/(jpeg|png|gif|webp)$/.test(file.type)) return toast("Можно отправить JPG, PNG, GIF или WEBP", "err");
            const url = URL.createObjectURL(file);
            const sh = openSheet(`<div class="head"><div><div class="title">Отправить картинку?</div><div class="sub">${esc(name || "Покупатель")} получит её в чате FunPay</div></div></div>
                <div class="img-preview"><img src="${url}" alt=""></div>
                <div class="img-acts"><button class="btn secondary" id="ip-cancel">Отмена</button><button class="btn" id="ip-send">${icon("send")}<span>Отправить</span></button></div>`);
            const done = () => { closeSheet(); setTimeout(() => URL.revokeObjectURL(url), 400); };
            sh.querySelector("#ip-cancel").addEventListener("click", done);
            sh.querySelector("#ip-send").addEventListener("click", () => { done(); sendImage(file); });
        }
        async function sendImage(file) {
            const temp = document.createElement("div");
            temp.className = "msg mine img-sending";
            temp.innerHTML = `<div class="bubble"><div class="msg-text">${icon("image")} Отправляю картинку…</div></div>`;
            scroll.append(temp); toBottom();
            try {
                const image = await imageToBase64(file);
                const r = await api(`/api/chats/${chat.id}/image`, { method: "POST", body: { image } });
                temp.remove();
                append(r.messages, true);
                if (!r.messages.length) setTimeout(poll, 1500);
                haptic("light");
            } catch (e) { temp.remove(); toast(e.message, "err"); notify("error"); }
        }
        if (isDesktop()) {
            input.addEventListener("paste", (e) => {
                const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
                if (!item) return;
                e.preventDefault();
                const f = item.getAsFile();
                if (f) previewImage(f);
            });
            box.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); box.classList.add("img-drop"); } });
            box.addEventListener("dragleave", (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("img-drop"); });
            box.addEventListener("drop", (e) => {
                box.classList.remove("img-drop");
                const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith("image/"));
                if (!f) return;
                e.preventDefault();
                previewImage(f);
            });
        }
        load();
        if (activeConvTimer) { clearInterval(activeConvTimer); activeConvTimer = null; }
        const convPollId = setInterval(() => {
            if (!alive()) { clearInterval(convPollId); if (activeConvTimer === convPollId) activeConvTimer = null; return; }
            if (navigator.onLine !== false) poll();
        }, 3000);
        activeConvTimer = convPollId;
        if (isDesktop()) {
            input.placeholder = "Сообщение… (Enter — отправить)";
            input.title = "Enter — отправить, Shift+Enter — новая строка";
            setTimeout(() => input.focus(), 50);
        }
    }

    // ---------- Предпросмотр шаблонов и автоответов ----------
    const TPL_DEMO_VARS = {
        "$username": "Alexey_GG",
        "$chat_name": "Alexey_GG",
        "$order_id": "#S94K2P1Q",
        "$order_title": "Telegram Stars · 500 звёзд",
        "$order_desc": "Telegram Stars · 500 звёзд · Мгновенно",
        "$order_desc_and_params": "Telegram Stars · 500 звёзд, По username",
        "$order_desc_or_lot_title": "Telegram Stars · 500 звёзд",
        "$order_link": "https://funpay.com/orders/S94K2P1Q/",
        "$game": "Telegram",
        "$category": "Звёзды",
        "$category_fullname": "Telegram · Звёзды",
        "$product": "KEY-7A9B-4C2D-8E1F",
        "$date": "17.12.2026",
        "$date_text": "17 декабря",
        "$full_date_text": "17 декабря 2026 года",
        "$time": "13:35",
        "$full_time": "13:35:12",
        "$message_text": "Здравствуйте, подскажите по заказу",
        "$sleep": "",
    };
    function renderTplPreviewText(raw, buyerName = "") {
        let out = String(raw || "");
        if (!out.trim()) return "";
        const map = { ...TPL_DEMO_VARS };
        if (buyerName) { map.$username = buyerName; map.$chat_name = buyerName; }
        for (const [k, v] of Object.entries(map)) {
            if (out.includes(k)) out = out.split(k).join(v);
        }
        out = out.replace(/\$photo=\d+/g, "[📷 Изображение]");
        return out.trim();
    }
    function tplPreviewHtml(raw, buyerName = "") {
        const text = renderTplPreviewText(raw, buyerName);
        const len = String(raw || "").length;
        return `<div class="tpl-prev-head"><span>Предпросмотр — как увидит покупатель</span><span class="muted tnum">${len} симв.</span></div>
            <div class="tpl-prev-stage">
                <div class="msg mine"><div class="bubble">${text ? `<div class="msg-text">${chatText(text)}</div>` : `<div class="msg-text muted">Начните вводить текст — здесь появится живой предпросмотр…</div>`}<div class="msg-meta"><span class="msg-badge">бот</span><span>13:35</span></div></div></div>
            </div>`;
    }

    async function openTemplates(name, onPick, onChanged) {
        const head = `<div class="head"><div class="ic tint-blue">${icon("layers")}</div><div style="flex:1;min-width:0"><div class="title">Шаблоны ответов</div><div class="sub">Общие с ботом Cardinal · $username — ник покупателя</div></div></div>`;
        const sh = openSheet(`<div class="detail" id="tpl">${head}${sk(58)}${sk(58)}</div>`);
        const box = sh.querySelector("#tpl");
        const quickVars = [["$username", "ник покупателя"], ["$date", "дата"], ["$time", "время"]];
        const draw = (items) => {
            chatTemplatesCache = items;
            if (onChanged) onChanged(items);
            box.innerHTML = head + (items.length
                ? `<div class="list tpl-list">${items.map((t, i) => `
                    <div class="item clickable" data-pick="${i}" role="button"><div class="body"><div class="tpl-text">${esc(t)}</div></div>
                    <button class="tpl-del" data-del="${i}" title="Удалить шаблон">${icon("trash")}</button></div>`).join("")}</div>`
                : `<div class="empty-sm">Шаблонов пока нет. Добавьте первый ниже — он появится и над полем ввода.</div>`)
                + `<div class="tpl-add">
                    <textarea id="tpl-new" maxlength="2000" placeholder="Новый шаблон, например: Здравствуйте, $username! Сейчас всё проверю."></textarea>
                    <div class="vars">${quickVars.map(([v, d]) => `<button type="button" class="var" data-tpl-ins="${esc(v)}"><code>${esc(v)}</code><span>${esc(d)}</span></button>`).join("")}</div>
                    <div class="tpl-preview" id="tpl-new-prev">${tplPreviewHtml("", name)}</div>
                    <button class="btn-sm primary" id="tpl-save">${icon("check")}<span>Добавить шаблон</span></button>
                </div>`;
            box.querySelectorAll("[data-pick]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-del]")) return;
                haptic("light");
                onPick(items[+el.dataset.pick].replace(/\$username/g, name || ""));
                closeSheet();
            }));
            box.querySelectorAll("[data-del]").forEach((el) => el.addEventListener("click", async () => {
                if (!(await confirmDialog("Удалить этот шаблон? Он пропадёт и в боте."))) return;
                try { draw((await api("/api/chats/templates", { method: "POST", body: { action: "delete", index: +el.dataset.del } })).templates); toast("Шаблон удалён"); }
                catch (err) { toast(err.message, "err"); }
            }));
            const ta = box.querySelector("#tpl-new");
            const prev = box.querySelector("#tpl-new-prev");
            const syncPrev = () => { if (prev && ta) prev.innerHTML = tplPreviewHtml(ta.value, name); };
            if (ta) ta.addEventListener("input", syncPrev);
            box.querySelectorAll("[data-tpl-ins]").forEach((b) => b.addEventListener("click", () => {
                if (!ta) return;
                const v = b.dataset.tplIns;
                const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
                ta.setRangeText(v, s, e, "end");
                ta.focus();
                haptic("light");
                syncPrev();
            }));
            const save = box.querySelector("#tpl-save");
            if (save) save.addEventListener("click", async () => {
                const text = ta ? ta.value : "";
                try { draw((await api("/api/chats/templates", { method: "POST", body: { action: "add", text } })).templates); toast("Шаблон добавлен"); }
                catch (err) { toast(err.message, "err"); }
            });
        };
        try { draw((await api("/api/chats/templates")).templates); }
        catch (e) { box.innerHTML = head + errorBox(e); }
    }

    const CH_PS = [25, 50, 100];
    let chatsPage = 1, chatsPs = lsPageSize("cp_ps_chats", CH_PS, 25);

    // ----- телефон: список чатов -----
    async function renderChats(screen, alive) {
        if (isDesktop()) return renderChatsDesk(screen, alive);
        paint(pageHead("Чаты") + sk(46) + sk(66 * 5));
        try { await loadChats(); } catch (e) { if (alive()) paint(pageHead("Чаты") + errorBox(e)); return; }
        if (!alive()) return;
        const sub = () => (chatState.unread ? `${chatState.unread} ${plural(chatState.unread, "непрочитанный", "непрочитанных", "непрочитанных")}` : "Все прочитаны")
            + (chatState.waiting ? ` · ждут ответа: ${chatState.waiting}` : "");
        paint(`${pageHead("Чаты", `<span id="ch-sub">${sub()}</span>`)}
            <label class="search">${icon("search")}<input id="ch-q" type="search" placeholder="Ник или текст сообщения" autocomplete="off" value="${esc(chatState.q)}"></label>
            <div id="ch-filters"></div>
            <div id="ch-list"></div>`);
        const drawList = () => {
            const fb = $("ch-filters");
            if (fb) {
                fb.innerHTML = chatFilterChipsHtml();
                fb.querySelectorAll("[data-chf]").forEach((b) => b.addEventListener("click", () => {
                    chatState.filter = b.dataset.chf; chatsPage = 1; haptic("light"); drawList();
                }));
            }
            const items = filteredChats();
            const listEl = $("ch-list");
            if (!items.length) { listEl.innerHTML = noChatsHtml(); }
            else {
                const pg = paginate(items, chatsPage, chatsPs); chatsPage = pg.page;
                listEl.innerHTML = `<div class="list">${pg.slice.map(chatItemHtml).join("")}</div>${pagerHtml("ch", pg, chatsPs, CH_PS)}`;
                bindPager(listEl, "ch", (p) => { chatsPage = p; drawList(); }, (s) => { chatsPs = s; chatsPage = 1; lsSet("cp_ps_chats", String(s)); drawList(); }, listEl);
            }
            const s = $("ch-sub"); if (s) s.textContent = sub();
        };
        drawList();
        $("ch-q").addEventListener("input", (e) => { chatState.q = e.target.value; chatsPage = 1; drawList(); });
        $("ch-list").addEventListener("click", (e) => {
            const el = e.target.closest("[data-chat]");
            if (!el) return;
            haptic();
            const c = chatState.list.find((x) => x.id === +el.dataset.chat);
            if (c) push({ type: "chat", id: c.id, name: c.name, avatar: c.avatar });
        });
        chatTimers.push(setInterval(async () => {
            if (!alive() || document.hidden) return;
            try { await loadChats(); if (alive()) drawList(); } catch (e) {}
        }, 5000));
    }

    // ----- телефон: переписка -----
    function renderChat(screen, alive) {
        document.body.classList.add("chat-open");
        paint(`<div class="chat-m">
            <div class="chat-m-head">
                ${inTelegram ? "" : `<button class="icon-btn" id="cm-back" aria-label="Назад">${icon("chevron", "flip")}</button>`}
                ${chatAva(screen)}
                <div class="body"><div class="t">${esc(screen.name || "Чат")}</div><div class="s" id="cm-sub">Переписка на FunPay</div></div>
                <button class="icon-btn" id="cm-rem" title="Поставить напоминание" aria-label="Напомнить">${icon("clock")}</button>
                <button class="icon-btn" id="cm-open" title="Открыть на FunPay" aria-label="Открыть на FunPay">${icon("external")}</button>
            </div>
            <div class="chat-scroll">${sk(44, 8, 16)}${sk(44, 8, 16)}${sk(44, 8, 16)}</div>
            ${composerHtml()}
        </div>`);
        const b = $("cm-back"); if (b) b.addEventListener("click", back);
        $("cm-rem").addEventListener("click", () => openReminderSheet({
            kind: "chat", chatId: screen.id, chatName: screen.name || "Покупатель",
            title: `Чат: ${screen.name || "Покупатель"}`,
            defaultNote: `Проверить чат с ${screen.name || "покупателем"}`,
        }));
        $("cm-open").addEventListener("click", () => openLink(`https://funpay.com/chat/?node=${screen.id}`));
        mountConversation($view.querySelector(".chat-m"), screen, alive, (info) => {
            const s = $("cm-sub"); if (s && info.blacklisted) s.textContent = "В чёрном списке";
        });
        api(`/api/chats/${screen.id}/buyer`).then((b) => {
            if (!alive() || !b || !b.trust) return;
            const s = $("cm-sub");
            if (!s) return;
            s.innerHTML = `<button type="button" class="cm-trust-btn" id="cm-trust-btn">${trustPillHtml(b.trust, true)}</button>`;
            const tb = $("cm-trust-btn");
            if (tb) tb.addEventListener("click", () => {
                haptic("light");
                const sums = Object.entries(b.sum || {}).map(([cur, v]) => money(v, cur)).join(" · ") || "—";
                openSheet(`<div class="detail">
                    <div class="head">${chatAva(screen)}<div style="flex:1;min-width:0"><div class="title">${esc(b.name || screen.name)}</div><div class="sub">Заказов: ${b.count || 0} · ${esc(sums)}</div></div></div>
                    ${trustCardHtml(b.trust)}
                    ${b.orders && b.orders.length ? `<div class="list" style="margin-top:10px">${b.orders.slice(0, 6).map((o) => `<div class="item"><div class="body"><div class="t">#${esc(o.id)}</div><div class="s">${esc(o.description || "")}</div></div><div class="right"><div class="price tnum">${money(o.price, o.currency)}</div>${statusBadge(o.status)}</div></div>`).join("")}</div>` : `<div class="empty-sm">Заказов от этого покупателя пока нет</div>`}
                </div>`);
            });
        }).catch(() => {});
    }

    // ----- Панель: список | переписка | покупатель -----
    function fitChatDesk() {
        const el = $("cd");
        if (!el) return;
        el.style.height = Math.max(440, innerHeight - el.getBoundingClientRect().top - 40) + "px";
    }
    window.addEventListener("resize", fitChatDesk);

    async function renderChatsDesk(screen, alive) {
        paint(`<div class="chat-desk" id="cd">
            <div class="cd-list">
                <div class="cd-top"><div class="cd-title">Чаты <span id="cd-unread"></span></div>
                    <label class="search">${icon("search")}<input id="cd-q" type="search" placeholder="Ник или текст · Enter — по всей переписке" autocomplete="off" value="${esc(chatState.q)}"></label>
                    <div id="cd-filters"></div></div>
                <div class="cd-items" id="cd-items">${sk(58, 6)}${sk(58, 6)}${sk(58, 6)}${sk(58, 6)}</div>
                <div id="cd-pager" style="padding:0 8px 8px"></div>
            </div>
            <div class="cd-conv" id="cd-conv">${emptyBox("chat", "Выберите чат", "Слева — все переписки с покупателями")}</div>
            <div class="cd-side" id="cd-side"></div>
        </div>`);
        fitChatDesk();
        const drawList = () => {
            const fb = $("cd-filters");
            if (fb) {
                fb.innerHTML = chatFilterChipsHtml();
                fb.querySelectorAll("[data-chf]").forEach((b) => b.addEventListener("click", () => {
                    chatState.filter = b.dataset.chf; chatState.deep = null; chatsPage = 1; drawList();
                }));
            }
            const pgEl = $("cd-pager");
            if (chatState.deep) { if (pgEl) pgEl.innerHTML = ""; return drawDeep(); }
            const items = filteredChats();
            const box = $("cd-items");
            if (!box) return;
            const top = box.scrollTop;
            if (!items.length) {
                box.innerHTML = noChatsHtml();
                if (pgEl) pgEl.innerHTML = "";
            } else {
                const pg = paginate(items, chatsPage, chatsPs); chatsPage = pg.page;
                box.innerHTML = pg.slice.map(chatItemHtml).join("");
                if (pgEl) {
                    pgEl.innerHTML = pagerHtml("chd", pg, chatsPs, CH_PS, true);
                    bindPager(pgEl, "chd", (p) => { chatsPage = p; box.scrollTop = 0; drawList(); }, (s) => { chatsPs = s; chatsPage = 1; lsSet("cp_ps_chats", String(s)); box.scrollTop = 0; drawList(); });
                }
            }
            box.scrollTop = top;
            const u = $("cd-unread"); if (u) u.textContent = chatState.unread ? chatState.unread : "";
        };
        try { await loadChats(); } catch (e) { if (alive()) $("cd-items").innerHTML = errorBox(e); return; }
        if (!alive()) return;
        drawList();
        // выбранный раньше чат (или открытый со страницы плагина) сразу показываем справа
        const pending = chatState.pending && chatState.pending.id === chatState.sel ? chatState.pending : null;
        chatState.pending = null;
        const pre = chatState.sel && (chatState.list.find((x) => x.id === chatState.sel) || pending);
        if (pre) openDeskChat(pre);
        $("cd-q").addEventListener("input", (e) => { chatState.q = e.target.value; chatState.deep = null; chatsPage = 1; drawList(); });
        // поиск по всей переписке (архив Cardinal+)
        const runDeep = async (q) => {
            const box = $("cd-items");
            box.innerHTML = sk(58, 6) + sk(58, 6) + sk(58, 6);
            try { chatState.deep = { ...(await api(`/api/chats/search?q=${encodeURIComponent(q)}`)), q }; }
            catch (err) { chatState.deep = null; toast(err.message, "err"); drawList(); return; }
            if (alive()) drawDeep();
        };
        $("cd-q").addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            const q = e.target.value.trim();
            if (q.length < 2) { toast("Введите хотя бы 2 символа", "err"); return; }
            runDeep(q);
        });
        function drawDeep() {
            const d = chatState.deep, box = $("cd-items");
            if (!d || !box) return;
            const rx = new RegExp(esc(d.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
            const mark = (t) => esc(t).replace(rx, (m) => `<mark>${m}</mark>`);
            const snip = (t) => { const i = t.toLowerCase().indexOf(d.q.toLowerCase()), s = Math.max(0, i - 50); return (s ? "…" : "") + t.slice(s, s + 170) + (t.length > s + 170 ? "…" : ""); };
            const found = d.results.length + d.chats.length + d.orders.length;
            box.innerHTML = `<div class="sr-head"><button class="link-btn" id="sr-back">${icon("chevron", "flip")}Все чаты</button><span class="muted">${found ? "" : "ничего не нашлось"}</span></div>
                ${d.orders.map((o) => `<div class="item sr-item" data-deep-chat="${esc(o.chat_id || "")}" data-deep-name="${esc(o.buyer)}"><div class="ic tint-amber">${icon("box")}</div>
                    <div class="body"><div class="t"><span class="txt">Заказ #${esc(o.id)} · ${esc(o.buyer)}</span></div><div class="s">${esc(o.description || "")}</div></div></div>`).join("")}
                ${d.chats.length ? `<div class="sr-sub">Чаты · ${d.chats.length}</div>` : ""}
                ${d.chats.map((c) => `<div class="item sr-item" data-deep-chat="${c.id}" data-deep-name="${esc(c.name)}">${chatAva(c)}<div class="body"><div class="t"><span class="txt">${mark(c.name)}</span></div><div class="s">${esc(c.last_text || "")}</div></div></div>`).join("")}
                ${d.results.length ? `<div class="sr-sub">В переписке · ${d.results.length}${d.results.length >= 60 ? "+" : ""}</div>` : ""}
                ${d.results.map((r) => `<div class="item sr-item" data-deep-chat="${r.chat_id}" data-deep-name="${esc(r.chat_name || "")}"><div class="body">
                    <div class="t"><span class="txt">${esc(r.chat_name || "Чат")}</span><span class="sr-when">${esc(r.when || tsDay(r.ts))}</span></div>
                    <div class="s sr-snip">${r.mine ? "Вы: " : ""}${mark(snip(r.text))}</div></div></div>`).join("")}
                <div class="sr-foot">В архиве ${num(d.messages, 0)} ${plural(d.messages, "сообщение", "сообщения", "сообщений")} из ${d.archived_chats} ${plural(d.archived_chats, "чата", "чатов", "чатов")} — всё, что Cardinal видел с момента обновления.
                    ${d.job && d.job.running ? `<br>Загружаю старые переписки: ${d.job.done} из ${d.job.total}…` : `<br><button class="link-btn" id="sr-index">Загрузить старые переписки (последние 50 чатов)</button>`}</div>`;
            $("sr-back").addEventListener("click", () => { chatState.deep = null; drawList(); });
            const ix = $("sr-index");
            if (ix) ix.addEventListener("click", async () => {
                ix.disabled = true;
                try {
                    await api("/api/chats/index", { method: "POST", body: { count: 50 } });
                    toast("Загружаю старые переписки — это займёт около минуты");
                    const t = setInterval(async () => {
                        if (!alive() || !chatState.deep) return clearInterval(t);
                        try {
                            const a = await api("/api/chats/archive");
                            chatState.deep = { ...chatState.deep, ...a };
                            if (!a.job || !a.job.running) { clearInterval(t); runDeep(chatState.deep.q); } else drawDeep();
                        } catch (e) { clearInterval(t); }
                    }, 2500);
                    chatTimers.push(t);
                } catch (err) { toast(err.message, "err"); ix.disabled = false; }
            });
        }
        $("cd-items").addEventListener("click", (e) => {
            const dc = e.target.closest("[data-deep-chat]");
            if (dc) {
                const id = +dc.dataset.deepChat;
                if (id) openDeskChat(chatState.list.find((x) => x.id === id) || { id, name: dc.dataset.deepName });
                else openChatByName(dc.dataset.deepName);
                return;
            }
            const el = e.target.closest("[data-chat]");
            if (!el) return;
            const c = chatState.list.find((x) => x.id === +el.dataset.chat);
            if (c && c.id !== chatState.sel) openDeskChat(c);
        });
        chatTimers.push(setInterval(async () => {
            if (!alive() || document.hidden) return;
            try { await loadChats(); if (alive()) drawList(); } catch (e) {}
        }, 5000));

        function openDeskChat(c) {
            chatState.sel = c.id;
            drawList();
            const token = ++convSeq;
            const convAlive = () => alive() && token === convSeq;
            $("cd-conv").innerHTML = `
                <div class="cd-head">${chatAva(c)}
                    <div class="body"><div class="t">${esc(c.name)}</div><div class="s" id="cd-sub">Переписка на FunPay</div></div>
                    <button class="btn-sm" id="cd-open">${icon("external")}<span>Открыть на FunPay</span></button></div>
                <div class="chat-scroll">${sk(44, 8, 16)}${sk(44, 8, 16)}${sk(44, 8, 16)}</div>
                ${composerHtml()}`;
            $("cd-open").addEventListener("click", () => openLink(`https://funpay.com/chat/?node=${c.id}`));
            mountConversation($("cd-conv"), c, convAlive);
            loadBuyerCard(c, convAlive);
        }
    }

    async function loadBuyerCard(c, alive) {
        const side = $("cd-side");
        if (!side) return;
        side.innerHTML = sk(170) + sk(240);
        let b;
        try { b = await api(`/api/chats/${c.id}/buyer`); } catch (e) { if (alive()) side.innerHTML = errorBox(e); return; }
        if (!alive()) return;
        const sums = Object.entries(b.sum || {}).map(([cur, v]) => money(v, cur)).join(" · ") || "—";
        const draw = () => {
            const tr = computeBuyerTrust(b);
            side.innerHTML = `
                <div class="panel buyer-card">
                    <div class="bc-top">${chatAva(c)}<div class="body"><div class="t">${esc(b.name || c.name)}</div>
                        <div class="s">${b.blacklisted ? `<span class="badge refunded plain">В чёрном списке</span>` : "Покупатель"}</div></div></div>
                    ${trustCardHtml(tr)}
                    <div class="bc-stats">
                        <div><div class="v tnum">${b.orders === null ? "—" : b.count}</div><div class="l">${plural(b.count, "заказ", "заказа", "заказов")}</div></div>
                        <div><div class="v tnum">${b.orders === null ? "—" : esc(sums)}</div><div class="l">потратил</div></div>
                    </div>
                    ${b.profile ? `<button class="btn secondary" data-link="${esc(b.profile)}">${icon("external")}<span>Профиль на FunPay</span></button>` : ""}
                    <button class="btn secondary" id="bc-rem">${icon("clock")}<span>Напомнить по чату</span></button>
                    <button class="btn ${b.blacklisted ? "secondary" : "danger"}" id="bc-bl">${icon(b.blacklisted ? "check" : "userx")}<span>${b.blacklisted ? "Убрать из чёрного списка" : "В чёрный список"}</span></button>
                </div>
                ${sectionHead("Заказы покупателя")}
                ${b.orders === null ? `<div class="empty-sm">Не удалось загрузить заказы с FunPay</div>`
                    : b.orders.length ? `<div class="list bc-orders">${b.orders.map((o) => `
                        <div class="item clickable" data-link="https://funpay.com/orders/${esc(o.id)}/" role="button">
                            <div class="body"><div class="t"><span class="txt">#${esc(o.id)}</span></div><div class="s">${esc(o.description || "")}</div></div>
                            <div class="right"><div class="price tnum">${money(o.price, o.currency)}</div>${statusBadge(o.status)}</div>
                        </div>`).join("")}</div>`
                    : `<div class="empty-sm">Этот покупатель ещё ничего не покупал у вас</div>`}`;
            const bcRem = $("bc-rem");
            if (bcRem) bcRem.addEventListener("click", () => openReminderSheet({
                kind: "chat", chatId: c.id, chatName: b.name || c.name,
                title: `Чат: ${b.name || c.name}`,
                defaultNote: `Написать / проверить чат с ${b.name || c.name}`,
            }));
            $("bc-bl").addEventListener("click", async () => {
                const name = b.name || c.name;
                if (!b.blacklisted && !(await confirmDialog(`Добавить ${name} в чёрный список? Cardinal перестанет выдавать ему товар и отвечать по правилам чёрного списка.`))) return;
                try {
                    await blacklistChange(b.blacklisted ? "remove" : "add", name);
                    b.blacklisted = !b.blacklisted;
                    const item = chatState.list && chatState.list.find((x) => x.id === c.id);
                    if (item) item.blacklisted = b.blacklisted;
                    draw();
                } catch (e) { toast(e.message, "err"); }
            });
        };
        draw();
    }

    // ---------- Склад автовыдачи ----------
    // Товарные файлы Cardinal (storage/products) и лоты с автовыдачей (configs/auto_delivery.cfg).
    // Телефон: посмотреть остатки и пополнить. Панель: ещё подключение лотов, текст выдачи, пороги, удаление.
    let stockData = null, stockSel = null;
    const SF_PS = [20, 50, 100], SI_PS = [50, 100, 200], SL_PS = [15, 30, 50];
    let stockFilesPage = 1, stockFilesPs = lsPageSize("cp_ps_sfiles", SF_PS, 20);
    let stockItemsPs = lsPageSize("cp_ps_sitems", SI_PS, 50);
    let stockLotsQ = "", stockLotsPage = 1, stockLotsPs = lsPageSize("cp_ps_slots", SL_PS, 15);
    const STOCK_ST = { empty: ["Пусто", "refunded", "tint-red"], low: ["Заканчивается", "paid", "tint-amber"], ok: ["В наличии", "closed", "tint-green"] };
    const stockBadge = (f) => `<span class="badge ${STOCK_ST[f.status][1]}">${STOCK_ST[f.status][0]}</span>`;
    const pcs = (n) => `${num(n, 0)} шт.`;

    async function loadStock() {
        const d = await api("/api/stock");
        stockData = d;
        state.stock = { empty: d.empty, low: d.low_count };
        updateStockBadge();
        return d;
    }
    function updateStockBadge() {
        const el = $("nav-stock");
        if (!el) return;
        const s = state.stock || {}, n = (s.empty || 0) + (s.low || 0);
        el.textContent = n || "";
        el.className = `cnt ${s.empty ? "red" : "amber"}`;
    }
    function stockSummary(d) {
        if (!d) return "Товары для автовыдачи Cardinal";
        const parts = [`${num(d.total, 0)} ${plural(d.total, "товар", "товара", "товаров")}`];
        if (d.empty) parts.push(`пусто: ${d.empty}`);
        if (d.low_count) parts.push(`заканчивается: ${d.low_count}`);
        return parts.join(" · ");
    }
    // вход в склад со страницы «Лоты»
    function stockEntryHtml() {
        const s = state.stock || {};
        const tint = s.empty ? "tint-red" : s.low ? "tint-amber" : "tint-brand";
        return `<button class="card stock-entry" id="stock-entry">
            <div class="ic ${tint}">${icon("inbox")}</div>
            <div class="body"><div class="t">Склад автовыдачи</div><div class="s" id="stock-entry-s">${esc(stockSummary(stockData))}</div></div>
            <span class="chev">${icon("chevron")}</span></button>`;
    }
    function bindStockEntry() {
        const b = $("stock-entry");
        if (!b) return;
        b.addEventListener("click", () => { haptic(); if (isDesktop()) setTab("stock"); else push({ type: "stock" }); });
        loadStock().then((d) => { const s = $("stock-entry-s"); if (s) s.textContent = stockSummary(d); }).catch(() => {});
    }

    function newFileSheet(after) {
        const sh = openSheet(`<div class="head"><div><div class="title">Новый файл с товарами</div>
                <div class="sub">Например: «Ключи CS2» или «Аккаунты Rust»</div></div></div>
            <div class="list"><div class="field"><label for="nf-name">Название</label>
                <input type="text" id="nf-name" maxlength="60" placeholder="Название файла" autocomplete="off">
                <div class="hint">Буквы, цифры, пробел, «-» и «_»</div></div></div>
            <button class="btn" id="nf-save" style="margin-top:14px">Создать</button>`);
        const inp = sh.querySelector("#nf-name");
        setTimeout(() => inp.focus(), 250);
        const save = async () => {
            const name = inp.value.trim();
            if (!name) return inp.focus();
            try {
                const r = await api("/api/stock/file", { method: "POST", body: { action: "create", name } });
                closeSheet(); notify("success"); toast(`Файл «${r.name}» создан`);
                after(r.name);
            } catch (e) { toast(e.message, "err"); notify("error"); }
        };
        sh.querySelector("#nf-save").addEventListener("click", save);
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
    }

    async function addProducts(name, textarea, dedupe) {
        const text = textarea.value;
        if (!text.trim()) { textarea.focus(); return null; }
        try {
            const r = await api("/api/stock/file", { method: "POST", body: { action: "add", name, text, dedupe } });
            textarea.value = "";
            textarea.dispatchEvent(new Event("input"));
            notify("success");
            toast(r.added ? `Добавлено: ${pcs(r.added)}${r.skipped ? `, повторов пропущено: ${r.skipped}` : ""}` : `Все ${pcs(r.skipped)} уже есть в файле`);
            return r;
        } catch (e) { toast(e.message, "err"); notify("error"); return null; }
    }

    function addBoxHtml() {
        return `<div class="stock-add">
            <textarea class="stock-ta" id="sa-text" placeholder="Каждый товар — с новой строки.&#10;Например: логин:пароль или ключ"></textarea>
            <div class="stock-add-f"><label class="chk"><input type="checkbox" id="sa-dedupe" checked> Пропускать повторы</label>
                <span class="grow muted" id="sa-n"></span>
                <button class="btn-sm primary" id="sa-add">${icon("plus")}<span>Добавить</span></button></div></div>`;
    }
    function bindAddBox(name, after) {
        const ta = $("sa-text"), n = $("sa-n");
        ta.addEventListener("input", () => {
            const c = ta.value.split("\n").filter((x) => x.trim()).length;
            n.textContent = c ? pcs(c) : "";
        });
        $("sa-add").addEventListener("click", async () => {
            const b = $("sa-add");
            b.disabled = true;
            const r = await addProducts(name, ta, $("sa-dedupe").checked);
            b.disabled = false;
            if (r) after(r);
        });
    }

    function itemsHtml(items, canDelete = true) {
        return items.map((x) => `<div class="stock-item"><span class="n">${x.i + 1}</span><span class="x">${esc(x.text)}</span>
            ${canDelete ? `<button class="del" data-del-item="${x.i}" title="Удалить товар">${icon("trash")}</button>` : ""}</div>`).join("");
    }
    async function deleteItem(name, item) {
        if (!(await confirmDialog(`Удалить товар из «${name}»?\n\n${item.text.slice(0, 200)}`))) return false;
        try {
            await api("/api/stock/file", { method: "POST", body: { action: "remove", name, index: item.i, text: item.text } });
            toast("Товар удалён");
            return true;
        } catch (e) { toast(e.message, "err"); notify("error"); return false; }
    }

    async function renderStock(screen, alive) {
        const desk = isDesktop();
        paint(pageHead("Склад", "Загружаю…") + sk(70) + sk(66 * 3));
        let d;
        try { d = await loadStock(); } catch (e) { if (alive()) paint(pageHead("Склад") + errorBox(e)); return; }
        if (!alive()) return;
        return desk ? stockDesk(d, alive) : stockMobile(d, alive);
    }

    const adOffBox = (d) => d.autodelivery ? "" : `<div class="warn-box">${icon("alert")}<p>Автовыдача выключена в настройках Cardinal — товары сейчас не выдаются. Включить: «Настройки» → «Автовыдача».</p></div>`;

    // ----- телефон -----
    function stockMobile(d, alive) {
        const right = `<button class="icon-btn" id="sf-new" aria-label="Новый файл">${icon("plus")}</button>`;
        paint(`${pageHead("Склад", esc(stockSummary(d)), right)}${adOffBox(d)}<div id="sf-files-wrap"></div>
            <div class="note">Подключить лот к автовыдаче и изменить текст выдачи можно в Панели на компьютере или в Telegram-боте Cardinal.</div>`);
        const open = (name) => push({ type: "stockfile", name });
        const drawFiles = () => {
            const wrap = $("sf-files-wrap");
            if (!d.files.length) {
                wrap.innerHTML = emptyBox("inbox", "Товаров пока нет", "Создайте файл и добавьте товары — Cardinal будет выдавать их покупателям сразу после оплаты.")
                    + `<button class="btn" id="sf-new2" style="max-width:360px;margin:0 auto">${icon("plus")}Создать файл</button>`;
                const n2 = $("sf-new2"); if (n2) n2.addEventListener("click", () => newFileSheet(open));
                return;
            }
            const pg = paginate(d.files, stockFilesPage, stockFilesPs); stockFilesPage = pg.page;
            wrap.innerHTML = `<div class="list">${pg.slice.map((f) => `
                <div class="item clickable stock-file" data-file="${esc(f.name)}" role="button">
                    <div class="ic ${STOCK_ST[f.status][2]}">${icon("inbox")}</div>
                    <div class="body"><div class="t"><span class="txt">${esc(f.name)}</span></div>
                        <div class="s">${f.lots.length ? esc(f.lots.join(", ")) : "не подключён к лотам"}</div></div>
                    <div class="right"><span class="cnt">${num(f.count, 0)}</span>${f.status !== "ok" ? stockBadge(f) : ""}</div>
                </div>`).join("")}</div>${pagerHtml("sfm", pg, stockFilesPs, SF_PS)}`;
            wrap.querySelectorAll("[data-file]").forEach((el) => el.addEventListener("click", () => { haptic(); open(el.dataset.file); }));
            bindPager(wrap, "sfm", (p) => { stockFilesPage = p; drawFiles(); }, (s) => { stockFilesPs = s; stockFilesPage = 1; lsSet("cp_ps_sfiles", String(s)); drawFiles(); }, wrap);
        };
        drawFiles();
        $("sf-new").addEventListener("click", () => newFileSheet(open));
    }

    async function renderStockFile(screen, alive) {
        const name = screen.name;
        paint(pageHead(name, "Загружаю…") + sk(150) + sk(66 * 4));
        let f;
        try { f = await api(`/api/stock/file?name=${encodeURIComponent(name)}`); }
        catch (e) { if (alive()) paint(pageHead(name) + errorBox(e)); return; }
        if (!alive()) return;
        let itemsPage = 1;
        const draw = () => {
            const box = $("sf-items");
            if (!f.count) { box.innerHTML = `<div class="empty-sm">В файле пока нет товаров</div>`; }
            else {
                const pg = paginate(f.items, itemsPage, stockItemsPs); itemsPage = pg.page;
                box.innerHTML = `<div class="stock-items">${itemsHtml(pg.slice)}</div>${pagerHtml("sfi", pg, stockItemsPs, SI_PS)}${f.count > f.items.length ? `<div class="note">Загружены первые ${num(f.items.length, 0)} из ${num(f.count, 0)}</div>` : ""}`;
                bindPager(box, "sfi", (p) => { itemsPage = p; draw(); }, (s) => { stockItemsPs = s; itemsPage = 1; lsSet("cp_ps_sitems", String(s)); draw(); }, box);
            }
            $("sf-sub").innerHTML = `${pcs(f.count)} · ${stockBadge(f)}`;
        };
        paint(`${pageHead(name, `<span id="sf-sub"></span>`)}
            ${f.lots.length ? `<div class="note" style="margin:-8px 4px 12px">Выдаётся в лотах: ${esc(f.lots.join(", "))}</div>` : ""}
            <div class="card">${addBoxHtml()}</div>
            ${sectionHead("Товары")}<div id="sf-items"></div>`);
        draw();
        const reload = async () => { try { f = await api(`/api/stock/file?name=${encodeURIComponent(name)}`); if (alive()) draw(); } catch (e) {} };
        bindAddBox(name, reload);
        $("sf-items").addEventListener("click", async (e) => {
            const b = e.target.closest("[data-del-item]");
            if (!b) return;
            const item = f.items.find((x) => x.i === +b.dataset.delItem);
            if (item && await deleteItem(name, item)) reload();
        });
    }

    // ----- Панель -----
    function stockDesk(d, alive) {
        const lotsCnt = d.lots.length;
        const kpi = (ic, tint, label, v, foot = "") => `<div class="kpi"><div class="h"><div class="ic ${tint}">${icon(ic)}</div>${label}</div><div class="v">${v}</div><div class="f">${foot}</div></div>`;
        const right = `<div style="display:flex;gap:8px"><button class="btn-sm" id="sd-new">${icon("plus")}<span>Новый файл</span></button>
            <button class="btn-sm primary" id="sd-link">${icon("tag")}<span>Подключить лот</span></button></div>`;
        if (!d.files.find((f) => f.name === stockSel)) stockSel = d.files.length ? d.files[0].name : null;
        paint(`${pageHead("Склад автовыдачи", esc(stockSummary(d)), right)}${adOffBox(d)}
            <div class="kpis">
                ${kpi("inbox", "tint-brand", "Товаров на складе", num(d.total, 0), `в ${d.files.length} ${plural(d.files.length, "файле", "файлах", "файлах")}`)}
                ${kpi("alert", d.empty ? "tint-red" : "tint-green", "Пустых файлов", d.empty, d.empty ? "автовыдача по ним не сработает" : "всё в наличии")}
                ${kpi("clock", d.low_count ? "tint-amber" : "tint-green", "Заканчивается", d.low_count, "порог настраивается у файла")}
                ${kpi("tag", "tint-brand", "Лотов с автовыдачей", lotsCnt, d.free_lots.length ? `ещё ${d.free_lots.length} без автовыдачи` : "")}
            </div>
            <div class="stock-grid">
                <div class="panel stock-files"><div class="panel-h"><div class="ic tint-brand">${icon("inbox")}</div><div><div class="t">Товарные файлы</div><div class="s">storage/products</div></div></div>
                    <div id="sd-files"></div></div>
                <div class="panel" id="sd-file"></div>
            </div>
            <div class="panel" style="margin-top:14px"><div class="panel-h"><div class="ic tint-brand">${icon("tag")}</div>
                <div style="flex:1"><div class="t">Лоты с автовыдачей</div><div class="s">Cardinal отправляет покупателю текст выдачи, а вместо $product — товар из файла</div></div></div>
                <label class="search" id="sd-lot-q-wrap" hidden style="margin-bottom:10px">${icon("search")}<input id="sd-lot-q" type="search" placeholder="Поиск по названию лота или файлу" value="${esc(stockLotsQ)}" autocomplete="off"></label>
                <div id="sd-lots"></div></div>`);

        const drawFiles = () => {
            const box = $("sd-files");
            if (!d.files.length) {
                box.innerHTML = `<div class="empty-sm">Файлов пока нет — создайте первый кнопкой «Новый файл».</div>`;
                return;
            }
            const pg = paginate(d.files, stockFilesPage, stockFilesPs); stockFilesPage = pg.page;
            box.innerHTML = `<div class="list" style="box-shadow:none">${pg.slice.map((f) => `
                <div class="item clickable stock-file ${f.name === stockSel ? "sel" : ""}" data-file="${esc(f.name)}" role="button">
                    <div class="ic ${STOCK_ST[f.status][2]}">${icon("inbox")}</div>
                    <div class="body"><div class="t"><span class="txt">${esc(f.name)}</span></div>
                        <div class="s">${f.lots.length ? `${f.lots.length} ${plural(f.lots.length, "лот", "лота", "лотов")}` : "без лотов"}</div></div>
                    <div class="right"><span class="cnt">${num(f.count, 0)}</span>${f.status !== "ok" ? stockBadge(f) : ""}</div></div>`).join("")}</div>${pagerHtml("sfd", pg, stockFilesPs, SF_PS, true)}`;
            bindPager(box, "sfd", (p) => { stockFilesPage = p; drawFiles(); }, (s) => { stockFilesPs = s; stockFilesPage = 1; lsSet("cp_ps_sfiles", String(s)); drawFiles(); });
        };
        drawFiles();
        const sdLotQ = $("sd-lot-q");
        if (sdLotQ) sdLotQ.addEventListener("input", (e) => { stockLotsQ = e.target.value; stockLotsPage = 1; drawStockLots(stockData || d, alive); });
        drawStockLots(d, alive);
        if (stockSel) openStockFile(stockSel, alive); else $("sd-file").innerHTML = emptyBox("inbox", "Нет товарных файлов", "Создайте файл, добавьте в него товары и подключите к лоту — Cardinal будет выдавать их сам.");

        $("sd-files").addEventListener("click", (e) => {
            const el = e.target.closest("[data-file]");
            if (!el || el.dataset.file === stockSel) return;
            stockSel = el.dataset.file;
            drawFiles();
            openStockFile(stockSel, alive);
        });
        $("sd-new").addEventListener("click", () => newFileSheet((name) => { stockSel = name; render(true); }));
        $("sd-link").addEventListener("click", () => linkLotSheet(d));
    }

    async function openStockFile(name, alive) {
        const box = $("sd-file");
        box.innerHTML = sk(40) + sk(160) + sk(200);
        let f;
        try { f = await api(`/api/stock/file?name=${encodeURIComponent(name)}`); }
        catch (e) { if (alive() && stockSel === name) box.innerHTML = errorBox(e); return; }
        if (!alive() || stockSel !== name) return;
        let q = "", itemsPage = 1;
        box.innerHTML = `<div class="panel-h"><div class="ic ${STOCK_ST[f.status][2]}">${icon("inbox")}</div>
                <div style="flex:1;min-width:0"><div class="t">${esc(f.name)}</div><div class="s" id="sd-sub"></div></div>
                <button class="btn-sm" id="sd-clear">${icon("trash")}<span>Очистить</span></button>
                <button class="btn-sm danger-sm" id="sd-del" title="Удалить файл">${icon("trash")}<span>Удалить файл</span></button></div>
            ${addBoxHtml()}
            <div class="stock-tools"><label class="search">${icon("search")}<input id="sd-q" type="search" placeholder="Найти товар" autocomplete="off"></label>
                <label class="low">Заканчивается, если осталось ≤ <input type="number" id="sd-low" min="0" max="100000" value="${f.low}"></label></div>
            <div id="sd-items"></div>`;
        const draw = () => {
            const items = q ? f.items.filter((x) => x.text.toLowerCase().includes(q)) : f.items;
            const itemsBox = $("sd-items");
            $("sd-sub").innerHTML = `${pcs(f.count)} · ${stockBadge(f)}${f.lots.length ? ` · ${esc(f.lots.join(", "))}` : " · не подключён к лотам"}`;
            if (!items.length) {
                itemsBox.innerHTML = `<div class="empty-sm">${f.count ? "Ничего не найдено" : "В файле пока нет товаров — вставьте их выше"}</div>`;
                return;
            }
            const pg = paginate(items, itemsPage, stockItemsPs); itemsPage = pg.page;
            itemsBox.innerHTML = `<div class="stock-items">${itemsHtml(pg.slice)}</div>${pagerHtml("sdi", pg, stockItemsPs, SI_PS, true)}${f.count > f.items.length ? `<div class="note">Загружены первые ${num(f.items.length, 0)} из ${num(f.count, 0)}</div>` : ""}`;
            bindPager(itemsBox, "sdi", (p) => { itemsPage = p; draw(); }, (s) => { stockItemsPs = s; itemsPage = 1; lsSet("cp_ps_sitems", String(s)); draw(); }, itemsBox);
        };
        draw();
        const reload = async () => {
            try { f = await api(`/api/stock/file?name=${encodeURIComponent(name)}`); } catch (e) { return; }
            if (!alive() || stockSel !== name) return;
            draw();
            refreshStockLists(alive);
        };
        bindAddBox(name, reload);
        $("sd-q").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); itemsPage = 1; draw(); });
        $("sd-items").addEventListener("click", async (e) => {
            const b = e.target.closest("[data-del-item]");
            if (!b) return;
            const item = f.items.find((x) => x.i === +b.dataset.delItem);
            if (item && await deleteItem(name, item)) reload();
        });
        $("sd-low").addEventListener("change", async (e) => {
            try {
                await api("/api/stock/file", { method: "POST", body: { action: "low", name, value: e.target.value } });
                toast("Сохранено"); reload();
            } catch (err) { toast(err.message, "err"); e.target.value = f.low; }
        });
        $("sd-clear").addEventListener("click", async () => {
            if (!f.count || !(await confirmDialog(`Удалить все товары из «${name}» (${pcs(f.count)})?\n\nЭто нельзя отменить.`))) return;
            try { await api("/api/stock/file", { method: "POST", body: { action: "clear", name } }); toast("Файл очищен"); reload(); }
            catch (err) { toast(err.message, "err"); }
        });
        $("sd-del").addEventListener("click", async () => {
            if (!(await confirmDialog(`Удалить файл «${name}»${f.count ? ` вместе с товарами (${pcs(f.count)})` : ""}?\n\nЭто нельзя отменить.`))) return;
            try { await api("/api/stock/file", { method: "POST", body: { action: "delete", name } }); toast("Файл удалён"); stockSel = null; render(true); }
            catch (err) { toast(err.message, "err"); notify("error"); }
        });
    }

    // после пополнения/удаления обновляем список файлов и лоты, не трогая открытый файл
    async function refreshStockLists(alive) {
        let d;
        try { d = await loadStock(); } catch (e) { return; }
        if (!alive()) return;
        $view.querySelectorAll("#sd-files [data-file]").forEach((el) => {
            const f = d.files.find((x) => x.name === el.dataset.file);
            if (!f) return;
            el.querySelector(".right").innerHTML = `<span class="cnt">${num(f.count, 0)}</span>${f.status !== "ok" ? stockBadge(f) : ""}`;
            el.querySelector(".ic").className = `ic ${STOCK_ST[f.status][2]}`;
        });
        drawStockLots(d, alive);
    }

    function drawStockLots(d, alive) {
        const box = $("sd-lots");
        if (!box) return;
        const qw = $("sd-lot-q-wrap");
        if (qw) qw.hidden = d.lots.length <= 10;
        const q = stockLotsQ.trim().toLowerCase();
        const filteredLots = q ? d.lots.filter((l) => String(l.title || "").toLowerCase().includes(q) || String(l.file || "").toLowerCase().includes(q)) : d.lots;
        const fileOpts = (cur) => `<option value="">— без файла, только текст —</option>` +
            d.files.map((f) => `<option value="${esc(f.name)}" ${f.file === cur ? "selected" : ""}>${esc(f.name)} (${num(f.count, 0)})</option>`).join("");
        if (!d.lots.length) {
            box.innerHTML = `<div class="empty-sm">Ни один лот не подключён к автовыдаче. Нажмите «Подключить лот» вверху.</div>`;
        } else if (!filteredLots.length) {
            box.innerHTML = `<div class="empty-sm">По запросу ничего не найдено</div>`;
        } else {
            const pg = paginate(filteredLots, stockLotsPage, stockLotsPs); stockLotsPage = pg.page;
            box.innerHTML = pg.slice.map((l) => `
            <div class="ad-row" data-i="${d.lots.indexOf(l)}">
                <div class="ad-main">
                    <div class="ad-t">${esc(l.title)}</div>
                    <div class="ad-s">${l.file ? (l.missing ? `<span class="badge refunded">файла ${esc(l.file)} нет</span>`
                        : `осталось <b class="${l.count === 0 ? "red" : ""}">${pcs(l.count)}</b>`) : "без товаров из файла"}${l.disabled ? ` · <span class="badge muted plain">выключена</span>` : ""}</div>
                </div>
                <select class="ad-file" data-act="file">${fileOpts(l.file)}</select>
                <span title="Автовыдача для этого лота">${sw(`data-act="on"`, !l.disabled)}</span>
                <button class="btn-sm" data-act="text">${icon("pencil")}<span>Текст</span></button>
                <button class="icon-btn sm" data-act="unlink" title="Отключить автовыдачу">${icon("trash")}</button>
                <div class="ad-edit" hidden>
                    <textarea class="stock-ta" rows="5">${esc(l.response)}</textarea>
                    <div class="stock-add-f"><span class="grow muted">$product — товар из файла, $username — ник покупателя, $order_id — номер заказа</span>
                        <button class="btn-sm" data-act="cancel">Отмена</button><button class="btn-sm primary" data-act="save">Сохранить</button></div>
                </div>
            </div>`).join("") + pagerHtml("sdl", pg, stockLotsPs, SL_PS, true);
            bindPager(box, "sdl", (p) => { stockLotsPage = p; drawStockLots(d, alive); }, (s) => { stockLotsPs = s; stockLotsPage = 1; lsSet("cp_ps_slots", String(s)); drawStockLots(d, alive); }, box);
        }

        // revert: при ошибке перерисовать строки, чтобы переключатель/список вернулись как было.
        // Для текста выдачи не нужно — пусть редактор останется открытым с введённым текстом.
        const update = async (l, body, ok, revert = true) => {
            try {
                await api("/api/stock/lot", { method: "POST", body: { action: "update", title: l.title, ...body } });
                toast(ok); notify("success");
                refreshStockLists(alive);
                return true;
            } catch (e) { toast(e.message, "err"); notify("error"); if (revert) refreshStockLists(alive); return false; }
        };
        box.onchange = (e) => {
            const row = e.target.closest(".ad-row");
            if (!row) return;
            const l = d.lots[+row.dataset.i];
            if (e.target.dataset.act === "file") update(l, { file: e.target.value }, e.target.value ? `«${l.title}» выдаёт товары из «${e.target.value}»` : "Файл отключён от лота");
            if (e.target.dataset.act === "on") update(l, { disabled: !e.target.checked }, e.target.checked ? "Автовыдача включена" : "Автовыдача лота выключена");
        };
        box.onclick = async (e) => {
            const b = e.target.closest("[data-act]");
            const row = b && b.closest(".ad-row");
            if (!row || b.tagName === "SELECT" || b.tagName === "INPUT") return;
            const l = d.lots[+row.dataset.i], edit = row.querySelector(".ad-edit");
            if (b.dataset.act === "text") { edit.hidden = !edit.hidden; if (!edit.hidden) edit.querySelector("textarea").focus(); }
            if (b.dataset.act === "cancel") { edit.hidden = true; edit.querySelector("textarea").value = l.response; }
            if (b.dataset.act === "save") {
                const response = edit.querySelector("textarea").value;
                if (await update(l, { response }, "Текст выдачи сохранён", false)) l.response = response;
            }
            if (b.dataset.act === "unlink") {
                if (!(await confirmDialog(`Отключить автовыдачу у лота «${l.title}»?\n\nТовары в файле останутся.`))) return;
                try { await api("/api/stock/lot", { method: "POST", body: { action: "unlink", title: l.title } }); toast("Автовыдача отключена"); render(true); }
                catch (err) { toast(err.message, "err"); }
            }
        };
    }

    function linkLotSheet(d) {
        const slug = (t) => t.replace(/[^А-Яа-яЁёA-Za-z0-9_\- ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
        const sh = openSheet(`<div class="head"><div><div class="title">Подключить лот к автовыдаче</div>
                <div class="sub">После оплаты Cardinal сам отправит покупателю товар из файла</div></div></div>
            <div class="list">
                <div class="field"><label for="ll-q">Лот</label>
                    ${d.free_lots.length ? `<input type="search" id="ll-q" placeholder="Найти среди ваших лотов" autocomplete="off">
                        <div class="ll-lots" id="ll-lots"></div>` : ""}
                    <input type="text" id="ll-title" placeholder="Название лота, как на FunPay" style="margin-top:8px">
                    <div class="hint">${d.free_lots.length ? "Выберите из списка или впишите название вручную" : "Впишите название лота точно как на FunPay"}</div></div>
                <div class="field"><label for="ll-file">Товары берутся из файла</label>
                    <select id="ll-file"><option value="__new">+ Новый файл</option>${d.files.map((f) => `<option value="${esc(f.name)}">${esc(f.name)} (${num(f.count, 0)})</option>`).join("")}<option value="">Без файла — только текст</option></select>
                    <input type="text" id="ll-new" placeholder="Название нового файла" maxlength="60" style="margin-top:8px"></div>
                <div class="field"><label for="ll-resp">Текст выдачи</label>
                    <textarea id="ll-resp">Спасибо за покупку, $username!\n\nВот твой товар:\n$product</textarea>
                    <div class="hint">$product — товар из файла, $username — ник покупателя</div></div>
            </div>
            <button class="btn" id="ll-save" style="margin-top:14px">Подключить</button>`);
        const title = sh.querySelector("#ll-title"), file = sh.querySelector("#ll-file"), nf = sh.querySelector("#ll-new"), lotsBox = sh.querySelector("#ll-lots");
        const syncNew = () => { nf.hidden = file.value !== "__new"; };
        const drawLots = (q = "") => {
            if (!lotsBox) return;
            const list = d.free_lots.filter((l) => !q || l.title.toLowerCase().includes(q)).slice(0, 50);
            lotsBox.innerHTML = list.length ? list.map((l) => `<button class="ll-lot ${l.title === title.value ? "sel" : ""}" data-t="${esc(l.title)}">
                <span>${esc(l.title)}</span><small>${esc(l.sub)}</small></button>`).join("") : `<div class="empty-sm">Не найдено</div>`;
        };
        drawLots();
        syncNew();
        if (lotsBox) {
            sh.querySelector("#ll-q").addEventListener("input", (e) => drawLots(e.target.value.trim().toLowerCase()));
            lotsBox.addEventListener("click", (e) => {
                const b = e.target.closest("[data-t]");
                if (!b) return;
                title.value = b.dataset.t;
                if (file.value === "__new" && !nf.value) nf.value = slug(b.dataset.t);
                drawLots(sh.querySelector("#ll-q").value.trim().toLowerCase());
            });
        }
        file.addEventListener("change", syncNew);
        sh.querySelector("#ll-save").addEventListener("click", async () => {
            const body = { action: "link", title: title.value.trim(), response: sh.querySelector("#ll-resp").value };
            if (!body.title) return title.focus();
            if (file.value === "__new") { if (!nf.value.trim()) return nf.focus(); body.new_file = nf.value.trim(); }
            else if (file.value) body.file = file.value;
            try {
                const r = await api("/api/stock/lot", { method: "POST", body });
                closeSheet(); notify("success");
                toast(`Лот подключён${r.file ? ` — товары из «${r.file.replace(/\.txt$/, "")}»` : ""}`);
                if (r.file) stockSel = r.file.replace(/\.txt$/, "");
                render(true);
            } catch (e) { toast(e.message, "err"); notify("error"); }
        });
    }

    // ---------- Статистика продаж (Панель + Мобильный) ----------
    let statsDays = 30, statsData = null;
    let statsGroup = "day";      // "day" | "week" | "month"
    let statsMetric = "revenue"; // "revenue" | "orders"
    let statsLotSort = "rev";    // "rev" | "cnt" | "profit"
    let statsLotQ = "";
    const STATS_PERIODS = [[7, "7 дней"], [30, "30 дней"], [90, "90 дней"], [365, "Год"]];
    const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
    let barsChartUid = 0;

    /** Aero-столбики с градиентом, средней линией и интерактивным тултипом (ПК + тап на телефоне). */
    function barsChart(el, items, opts = {}) {
        const uid = ++barsChartUid;
        let activeIdx = -1;
        const chart = {
            draw() {
                const W = Math.max(280, el.clientWidth || 700), H = opts.height || 220;
                const padL = opts.noAxis ? 8 : 54, padR = 10, padT = 14, padB = 26;
                const vals = items.map((i) => i.value);
                const max = niceMax(Math.max(0, ...vals) * 1.12 || 1);
                const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
                const iw = W - padL - padR, ih = H - padT - padB, n = items.length || 1;
                const step = iw / n, bw = Math.max(4, Math.min(36, step * 0.66));
                const fmt = opts.fmt || shortMoney;
                const defs = `<defs>
                    <linearGradient id="bgA${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="var(--brand-2)" stop-opacity="0.98"/>
                        <stop offset="100%" stop-color="var(--brand)" stop-opacity="0.88"/>
                    </linearGradient>
                    <linearGradient id="bgH${uid}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="var(--teal)" stop-opacity="0.95"/>
                        <stop offset="100%" stop-color="var(--blue)" stop-opacity="0.85"/>
                    </linearGradient>
                </defs>`;
                let g = "";
                if (!opts.noAxis) for (let k = 0; k <= 4; k++) {
                    const y = padT + ih * (1 - k / 4);
                    g += `<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/>
                        <text class="axis-t" x="${padL - 8}" y="${y + 4}" text-anchor="end">${k ? fmt(max * k / 4) : "0"}</text>`;
                }
                const avgY = avg > 0 && opts.showAvg ? padT + ih - (ih * avg / max) : null;
                const avgLine = avgY !== null ? `<line class="avg-l" x1="${padL}" x2="${W - padR}" y1="${avgY}" y2="${avgY}"/>` : "";
                const every = Math.max(1, Math.ceil(n / (opts.maxLabels || 12)));
                const bars = items.map((it, i) => {
                    const h = it.value > 0 ? Math.max(3, ih * it.value / max) : 0;
                    const x = padL + i * step + (step - bw) / 2, y = padT + ih - h;
                    const r = Math.min(7, bw / 2);
                    const fill = it.hl ? `url(#bgH${uid})` : `url(#bgA${uid})`;
                    return `<g class="bar-g ${i === activeIdx ? "act" : ""}" data-bi="${i}">
                        <rect class="bar-hit" x="${padL + i * step}" y="${padT}" width="${step}" height="${ih}"><title>${esc(it.tip)}</title></rect>
                        <rect class="bar-r aero-bar ${it.hl ? "hl" : ""}" x="${x}" y="${y}" width="${bw}" height="${h}" rx="${r}" fill="${fill}"><title>${esc(it.tip)}</title></rect>
                    </g>`;
                }).join("");
                const labels = items.map((it, i) => i % every === 0 || (i === n - 1 && n <= 31)
                    ? `<text class="axis-t" x="${padL + i * step + step / 2}" y="${H - 6}" text-anchor="middle">${esc(it.label)}</text>` : "").join("");
                const tipText = activeIdx >= 0 && items[activeIdx] ? items[activeIdx].tip : (opts.hint || "");
                el.innerHTML = `${opts.tipBox ? `<div class="st-tip" data-tip>${esc(tipText || "Наведите или нажмите на столбик")}</div>` : ""}
                    <svg viewBox="0 0 ${W} ${H}" height="${H}">${defs}${g}${avgLine}<line class="grid-l" x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}"/>${bars}${labels}</svg>`;
                if (opts.tipBox) {
                    const tipEl = el.querySelector("[data-tip]");
                    const pick = (idx) => {
                        activeIdx = idx;
                        el.querySelectorAll(".bar-g").forEach((node) => node.classList.toggle("act", +node.dataset.bi === idx));
                        if (tipEl && items[idx]) tipEl.textContent = items[idx].tip;
                    };
                    el.querySelectorAll(".bar-g").forEach((node) => {
                        node.addEventListener("mouseenter", () => pick(+node.dataset.bi));
                        node.addEventListener("click", () => { haptic("light"); pick(+node.dataset.bi); });
                    });
                }
            },
        };
        registerChart(el, chart);
        chart.draw();
        return chart;
    }

    function statsMoney(sum, main) {
        const entries = Object.entries(sum || {}).sort((a, b) => (b[0] === main) - (a[0] === main) || b[1] - a[1]);
        if (!entries.length) return money(0, main || "₽");
        return entries.map(([cur, v], i) => i ? `<small>+ ${money(v, cur)}</small>` : money(v, cur)).join(" ");
    }

    function statsCsv(d) {
        const rows = [["Дата", "Номер", "Товар", "Покупатель", "Кол-во", "Цена", "Валюта", "Статус", "Раздел"]];
        const st = { paid: "Оплачен", closed: "Закрыт", refunded: "Возврат", partially_refunded: "Частичный возврат" };
        for (const o of d.orders) rows.push([o.date ? o.date.replace("T", " ").slice(0, 16) : "", o.id, o.description, o.buyer,
            o.amount || 1, String(o.price).replace(".", ","), o.currency, st[o.status] || o.status, o.subcategory || ""]);
        const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        a.download = `funpay-orders-${new Date().toISOString().slice(0, 10)}-${d.summary.days}d.csv`;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        toast(`Скачан файл: ${num(d.orders.length, 0)} заказов — открывается в Excel`);
    }

    function buildStatsSeries(s, main, group, metric) {
        const byDay = s.by_day || [];
        if (group === "month") {
            const m = new Map();
            for (const x of byDay) {
                const k = x.date.slice(0, 7);
                const e = m.get(k) || { count: 0, rev: 0 };
                e.count += x.count || 0;
                e.rev += (x.sum && x.sum[main]) || 0;
                m.set(k, e);
            }
            return [...m.entries()].map(([k, e]) => {
                const ml = MONTHS_SHORT[+k.slice(5, 7) - 1] || k;
                return {
                    label: ml,
                    value: metric === "orders" ? e.count : e.rev,
                    tip: `${ml} ${k.slice(0, 4)}: ${money(e.rev, main)} · ${e.count} ${plural(e.count, "заказ", "заказа", "заказов")}`,
                };
            });
        }
        if (group === "week") {
            const weeks = [];
            for (let i = 0; i < byDay.length; i += 7) {
                const chunk = byDay.slice(i, i + 7);
                if (!chunk.length) continue;
                const d0 = dayDate(chunk[0].date), d1 = dayDate(chunk[chunk.length - 1].date);
                let count = 0, rev = 0;
                for (const x of chunk) { count += x.count || 0; rev += (x.sum && x.sum[main]) || 0; }
                const l0 = d0.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
                const l1 = d1.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
                weeks.push({
                    label: l0,
                    value: metric === "orders" ? count : rev,
                    hl: i + 7 >= byDay.length,
                    tip: `${l0} – ${l1}: ${money(rev, main)} · ${count} ${plural(count, "заказ", "заказа", "заказов")}`,
                });
            }
            return weeks;
        }
        return byDay.map((x) => {
            const dt = dayDate(x.date);
            const rev = (x.sum && x.sum[main]) || 0;
            const cnt = x.count || 0;
            return {
                label: dt.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", ""),
                value: metric === "orders" ? cnt : rev,
                hl: dt.getDay() === 0 || dt.getDay() === 6,
                tip: `${dt.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" })}: ${money(rev, main)} · ${cnt} ${plural(cnt, "заказ", "заказа", "заказов")}`,
            };
        });
    }

    function computePeriodCompare(d, s, main) {
        const curRev = (s.revenue && s.revenue[main]) || 0;
        if (d.prev && (d.prev.orders || (d.prev.revenue && d.prev.revenue[main]))) {
            const pRev = (d.prev.revenue && d.prev.revenue[main]) || 0;
            return {
                label: `Текущие ${s.days} дн. vs предыдущие ${s.days} дн.`,
                cur: { rev: curRev, orders: s.orders || 0, avg: s.avg || 0, refunds: s.refunds || 0 },
                prev: { rev: pRev, orders: d.prev.orders || 0, avg: d.prev.avg || 0, refunds: d.prev.refunds || 0 },
            };
        }
        const days = s.by_day || [];
        if (days.length < 4) return null;
        const mid = Math.floor(days.length / 2);
        const first = days.slice(0, mid);
        const second = days.slice(mid);
        const sumHalf = (arr) => {
            let rev = 0, orders = 0;
            for (const x of arr) { rev += (x.sum && x.sum[main]) || 0; orders += x.count || 0; }
            return { rev, orders, avg: orders ? rev / orders : 0 };
        };
        const p1 = sumHalf(first), p2 = sumHalf(second);
        return {
            label: `Вторая половина (${second.length} дн.) vs первая (${first.length} дн.)`,
            cur: { ...p2, refunds: null },
            prev: { ...p1, refunds: null },
        };
    }

    function cmpDeltaBadge(cur, prev, invert = false) {
        if (prev === 0 && cur === 0) return `<span class="delta flat">0%</span>`;
        if (prev === 0) return `<span class="delta ${invert ? "down" : "up"}">+100%</span>`;
        const pct = Math.round(((cur - prev) / prev) * 100);
        if (pct === 0) return `<span class="delta flat">0%</span>`;
        const good = invert ? pct < 0 : pct > 0;
        return `<span class="delta ${good ? "up" : "down"}">${pct > 0 ? "+" : ""}${pct}%</span>`;
    }

    async function renderStats(screen, alive, refresh) {
        const right = () => `<div class="st-head">
            <div class="chips st-periods">${STATS_PERIODS.map(([v, l]) => `<button class="chip ${v === statsDays ? "active" : ""}" data-days="${v}">${l}</button>`).join("")}</div>
            <button class="btn-sm" id="st-csv" title="Скачать заказы за период (CSV для Excel)" ${statsData ? "" : "disabled"}>${icon("upload")}<span>CSV</span></button>
            <button class="icon-btn" id="st-reload" title="Загрузить заново с FunPay">${icon("refresh")}</button></div>`;
        const bindHead = () => {
            $view.querySelectorAll("[data-days]").forEach((b) => b.addEventListener("click", () => {
                const v = +b.dataset.days;
                if (v === statsDays) return;
                haptic("light"); statsDays = v; statsData = null;
                statsGroup = v === 365 ? "month" : "day";
                render();
            }));
            $("st-reload").addEventListener("click", () => { statsData = null; render(true); });
            const c = $("st-csv"); if (c) c.addEventListener("click", () => statsData && statsCsv(statsData));
        };
        paint(pageHead("Статистика продаж", `<span id="st-progress">Загружаю заказы с FunPay…</span>`, right()) +
            `<div class="kpis k5">${sk(108, 0).repeat(5)}</div>` + sk(280) + sk(240));
        bindHead();

        let d, first = true;
        while (true) {
            try { d = await api(`/api/stats?days=${statsDays}${refresh === true && first ? "&refresh=1" : ""}`); }
            catch (e) { if (alive()) { paint(pageHead("Статистика продаж", "", right()) + errorBox(e)); bindHead(); } return; }
            first = false;
            if (!alive()) return;
            if (d.ready) break;
            const p = $("st-progress");
            if (p) p.textContent = d.pages ? `Загружаю заказы с FunPay… страниц: ${d.pages}` : "Загружаю заказы с FunPay…";
            await new Promise((r) => setTimeout(r, 1500));
            if (!alive()) return;
        }
        statsData = d;
        const s = d.summary, main = s.currency || "₽";
        if (s.days === 365 && statsGroup === "day") statsGroup = "month";
        if (s.days !== 365 && statsGroup === "month") statsGroup = "day";

        const period = STATS_PERIODS.find(([v]) => v === s.days)[1].toLowerCase();
        const sub = `За ${s.days === 365 ? "год" : period} · ${num(d.orders.length, 0)} ${plural(d.orders.length, "заказ", "заказа", "заказов")} · обновлено ${new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
        const kpi = (ic, tint, label, v, foot) => `<div class="kpi"><div class="h"><div class="ic ${tint}">${icon(ic)}</div>${label}</div><div class="v">${v}</div><div class="f">${foot}</div></div>`;

        const cmp = computePeriodCompare(d, s, main);
        const cmpCard = cmp ? (() => {
            const rows = [
                ["Выручка", cmp.cur.rev, cmp.prev.rev, (v) => money(v, main), false],
                ["Заказов", cmp.cur.orders, cmp.prev.orders, (v) => num(v, 0), false],
                ["Средний чек", cmp.cur.avg, cmp.prev.avg, (v) => money(v, main), false],
                ...(cmp.cur.refunds !== null ? [["Возвраты", cmp.cur.refunds, cmp.prev.refunds, (v) => num(v, 0), true]] : []),
            ];
            return `<div class="panel st-cmp" style="margin-bottom:14px">
                <div class="panel-h"><div class="ic tint-teal">${icon("trend")}</div>
                    <div class="grow"><div class="t">Сравнение периодов</div><div class="s">${esc(cmp.label)}</div></div></div>
                <div class="st-cmp-grid">${rows.map(([lbl, cv, pv, f, inv]) => {
                    const mx = Math.max(1, cv, pv);
                    return `<div class="st-cmp-item">
                        <div class="st-cmp-top"><span>${lbl}</span>${cmpDeltaBadge(cv, pv, inv)}</div>
                        <div class="st-cmp-vals"><b class="tnum">${f(cv)}</b><span class="muted tnum">было ${f(pv)}</span></div>
                        <div class="st-cmp-bars">
                            <div class="st-cmp-bar cur"><i style="width:${Math.max(4, Math.round(cv / mx * 100))}%"></i></div>
                            <div class="st-cmp-bar prev"><i style="width:${Math.max(4, Math.round(pv / mx * 100))}%"></i></div>
                        </div>
                    </div>`;
                }).join("")}</div></div>`;
        })() : "";

        const series0 = buildStatsSeries(s, main, statsGroup, statsMetric);
        const best = series0.reduce((a, b) => (b.value > (a ? a.value : -1) ? b : a), null);
        const hours = s.by_hour.map((c, h) => ({ label: h % 3 === 0 ? String(h) : "", value: c, tip: `${h}:00–${h}:59 — ${c} ${plural(c, "заказ", "заказа", "заказов")}` }));
        const peak = s.by_hour.indexOf(Math.max(...s.by_hour));

        const pr = d.profit;
        const profitBlock = pr ? `<div class="panel profit-strip"><div class="ic tint-green">${icon("coins")}</div>
                <div><div class="pv tnum">${money(pr.profit, main)}</div><div class="pk">чистая прибыль${pr.margin != null ? ` · маржа ${num(pr.margin, 1)}%` : ""}</div></div>
                <div><div class="pv tnum" style="font-size:17px">${money(pr.cost, main)}</div><div class="pk">себестоимость</div></div>
                ${pr.unknown ? `<div><div class="pv tnum" style="font-size:17px">${pr.unknown}</div><div class="pk">${plural(pr.unknown, "заказ", "заказа", "заказов")} без себестоимости — не в прибыли</div></div>` : ""}
                <div class="grow"></div><button class="btn-sm" id="st-costs">${icon("pencil")}<span>Себестоимость</span></button></div>`
            : `<div class="profit-cta">${icon("coins")}<div class="grow">Укажите, сколько вам стоит товар, — увидите чистую прибыль по дням и товарам.</div><button class="btn-sm primary" id="st-costs">Указать себестоимость</button></div>`;
        const buyersRows = s.top_buyers.map((b) => `<tr data-buyer="${esc(b.id || "")}"><td><div class="who">${chatAva({ name: b.name })}<span class="desc">${esc(b.name)}</span></div></td>
            <td class="num">${num(b.count, 0)}</td><td class="num">${statsMoney(b.sum, main)}</td>
            <td class="num muted">${b.last ? new Date(b.last).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : ""}</td></tr>`).join("");

        const groupOpts = s.days === 365 ? [["month", "Месяцы"], ["week", "Недели"]] : [["day", "Дни"], ["week", "Недели"]];

        paint(`${pageHead("Статистика продаж", esc(sub), right())}
            ${d.partial ? `<div class="warn-box">${icon("alert")}<p>FunPay отдал не всю историю — показаны заказы с ${new Date(d.covered_from).toLocaleDateString("ru-RU")}. Это ограничение, чтобы не нагружать аккаунт запросами.</p></div>` : ""}
            <div class="kpis k5">
                ${kpi("coins", "tint-brand", "Выручка", statsMoney(s.revenue, main), `${cmp ? cmpDeltaBadge(cmp.cur.rev, cmp.prev.rev) + " · " : ""}${num(s.items, 0)} ${plural(s.items, "товар", "товара", "товаров")}`)}
                ${kpi("box", "tint-blue", "Заказов", num(s.orders, 0), `${cmp ? cmpDeltaBadge(cmp.cur.orders, cmp.prev.orders) + " · " : ""}${s.paid ? `ждут ${s.paid}` : "все подтверждены"}`)}
                ${kpi("tag", "tint-violet", "Средний чек", money(s.avg, main), best && best.value ? `пик: ${esc(best.label)}` : "")}
                ${kpi("restore", s.refunds ? "tint-red" : "tint-green", "Возвраты", num(s.refunds, 0), `${s.refund_rate}% заказов`)}
                ${kpi("users", "tint-amber", "Покупателей", num(s.buyers, 0), `вернулись: ${s.repeat_buyers} (${s.repeat_rate}%)`)}
            </div>
            ${profitBlock}
            ${cmpCard}
            <div class="panel" style="margin-bottom:14px">
                <div class="panel-h st-chart-h">
                    <div class="ic tint-brand">${icon("chart")}</div>
                    <div class="grow"><div class="t" id="st-chart-t">Динамика</div><div class="s" id="st-chart-s"></div></div>
                    <div class="st-chart-ctrls">
                        <div class="segmented st-seg" id="st-seg-m">
                            <button type="button" data-sm="revenue" class="${statsMetric === "revenue" ? "active" : ""}">Выручка</button>
                            <button type="button" data-sm="orders" class="${statsMetric === "orders" ? "active" : ""}">Заказы</button>
                        </div>
                        <div class="segmented st-seg" id="st-seg-g">
                            ${groupOpts.map(([k, l]) => `<button type="button" data-sg="${k}" class="${statsGroup === k ? "active" : ""}">${l}</button>`).join("")}
                        </div>
                    </div>
                </div>
                <div class="chart st-chart" id="st-days"></div>
            </div>
            ${salesHeatmapHtml(s.by_day || [], main)}
            <div class="st-grid">
                <div class="panel"><div class="panel-h"><div class="ic tint-violet">${icon("clock")}</div>
                    <div><div class="t">Когда покупают</div><div class="s">${s.orders ? `чаще всего с ${peak}:00 до ${peak + 1}:00` : "заказов пока нет"}</div></div></div>
                    <div class="chart" id="st-hours"></div></div>
                <div class="panel"><div class="panel-h"><div class="ic tint-amber">${icon("star")}</div><div><div class="t">Постоянные покупатели</div>
                    <div class="s">Топ по выручке · нажмите, чтобы открыть профиль</div></div></div>
                    ${buyersRows ? `<div class="table-wrap"><table class="table st-table"><thead><tr><th>Покупатель</th><th class="num">Заказов</th><th class="num">Сумма</th><th class="num">Последний</th></tr></thead><tbody>${buyersRows}</tbody></table></div>` : `<div class="empty-sm">Пока нет покупателей за этот период</div>`}</div>
            </div>
            <div class="panel" style="margin-top:14px">
                <div class="panel-h st-lots-h">
                    <div class="ic tint-blue">${icon("tag")}</div>
                    <div class="grow"><div class="t">Топ лотов</div><div class="s">Доля в выручке, продажи и прибыль за период</div></div>
                    <div class="st-lots-tools">
                        <input id="st-lot-q" class="st-mini-in" type="search" placeholder="Фильтр по названию…" value="${esc(statsLotQ)}">
                        <select id="st-lot-sort" class="st-mini-sel">
                            <option value="rev" ${statsLotSort === "rev" ? "selected" : ""}>По выручке</option>
                            <option value="cnt" ${statsLotSort === "cnt" ? "selected" : ""}>По продажам</option>
                            <option value="profit" ${statsLotSort === "profit" ? "selected" : ""}>По прибыли</option>
                        </select>
                    </div>
                </div>
                <div id="st-lots-body"></div>
            </div>`);
        bindHead();

        const drawMainChart = () => {
            const ser = buildStatsSeries(s, main, statsGroup, statsMetric);
            const tMap = {
                revenue: { day: "Выручка по дням", week: "Выручка по неделям", month: "Выручка по месяцам" },
                orders: { day: "Заказы по дням", week: "Заказы по неделям", month: "Заказы по месяцам" },
            };
            $("st-chart-t").textContent = tMap[statsMetric][statsGroup] || "Динамика";
            $("st-chart-s").textContent = (statsMetric === "revenue" ? main : "шт.")
                + (statsGroup === "day" ? " · выходные выделены · пунктир — среднее" : " · пунктир — среднее");
            barsChart($("st-days"), ser, {
                height: 245,
                maxLabels: statsGroup === "week" ? 10 : (s.days === 7 ? 7 : 12),
                fmt: statsMetric === "orders" ? (v) => num(v, 0) : shortMoney,
                showAvg: true,
                tipBox: true,
                hint: ser.length ? `Пик: ${ser.reduce((a, b) => (b.value > a.value ? b : a), ser[0]).tip}` : "",
            });
        };
        drawMainChart();
        bindSalesHeatmap();

        $view.querySelectorAll("[data-sm]").forEach((b) => b.addEventListener("click", () => {
            if (statsMetric === b.dataset.sm) return;
            statsMetric = b.dataset.sm; haptic("light");
            $view.querySelectorAll("[data-sm]").forEach((x) => x.classList.toggle("active", x === b));
            drawMainChart();
        bindSalesHeatmap();
        }));
        $view.querySelectorAll("[data-sg]").forEach((b) => b.addEventListener("click", () => {
            if (statsGroup === b.dataset.sg) return;
            statsGroup = b.dataset.sg; haptic("light");
            $view.querySelectorAll("[data-sg]").forEach((x) => x.classList.toggle("active", x === b));
            drawMainChart();
        bindSalesHeatmap();
        }));

        const totalRevMain = Math.max(1, (s.revenue && s.revenue[main]) || 0);
        const drawTopLots = () => {
            const q = statsLotQ.trim().toLowerCase();
            let list = (s.top_lots || []).filter((l) => !q || String(l.title || "").toLowerCase().includes(q));
            if (statsLotSort === "cnt") list = [...list].sort((a, b) => (b.count || 0) - (a.count || 0));
            else if (statsLotSort === "profit") list = [...list].sort((a, b) => (b.profit ?? -1e12) - (a.profit ?? -1e12));
            else list = [...list].sort((a, b) => ((b.sum && b.sum[main]) || 0) - ((a.sum && a.sum[main]) || 0));
            const box = $("st-lots-body");
            if (!box) return;
            if (!list.length) { box.innerHTML = `<div class="empty-sm">${q ? "По запросу лоты не найдены" : "Нет продаж за этот период"}</div>`; return; }
            box.innerHTML = `<div class="table-wrap"><table class="table st-table"><thead><tr><th>Товар и доля выручки</th><th class="num">Продаж</th><th class="num">Возвратов</th><th class="num">Выручка</th><th class="num" title="Себестоимость 1 шт.">Себест.</th><th class="num">Прибыль</th></tr></thead><tbody>
                ${list.map((l) => {
                    const lv = (l.sum && l.sum[main]) || 0;
                    const pct = Math.min(100, Math.round((lv / totalRevMain) * 100));
                    return `<tr><td><div class="desc" title="${esc(l.title)}">${esc(l.title)}</div>
                        <div class="st-lot-share"><div class="st-lot-bar"><i style="width:${Math.max(2, pct)}%"></i></div><span>${pct}%</span></div></td>
                        <td class="num">${num(l.count, 0)}</td><td class="num ${l.refunds ? "red-t" : "muted"}">${l.refunds || "—"}</td><td class="num">${statsMoney(l.sum, main)}</td>
                        <td class="num muted">${l.unit_cost != null ? money(l.unit_cost, main) : "—"}</td><td class="num">${l.profit != null ? money(l.profit, main) : `<span class="muted">—</span>`}</td></tr>`;
                }).join("")}</tbody></table></div>`;
        };
        drawTopLots();
        $("st-lot-q").addEventListener("input", (e) => { statsLotQ = e.target.value; drawTopLots(); });
        $("st-lot-sort").addEventListener("change", (e) => { statsLotSort = e.target.value; drawTopLots(); });

        $("st-costs").addEventListener("click", () => costsSheet(d, () => { statsData = null; render(); }));
        barsChart($("st-hours"), hours, { height: 185, fmt: (v) => num(v, 0), maxLabels: 24, tipBox: true });
        $view.querySelectorAll("tr[data-buyer]").forEach((tr) => tr.addEventListener("click", () => {
            if (tr.dataset.buyer) openLink(`https://funpay.com/users/${tr.dataset.buyer}/`);
        }));
    }

    // ---------- Настройки ----------
    const SETTING_ICONS = {
        autoRaise: ["up", "brand"], autoResponse: ["chat", "blue"], autoDelivery: ["send", "green"],
        multiDelivery: ["layers", "violet"], autoRestore: ["restore", "teal"], autoDisable: ["pause", "amber"],
        sendGreetings: ["smile", "amber"], confirmReminder: ["clock", "blue"], autoTicket: ["inbox", "teal"], dailyReport: ["chart", "violet"], onlyNewChats: ["sparkle", "violet"], sendReply: ["check", "green"],
        keepSentMessagesUnread: ["eyeoff", "gray"], oldMsgGetMode: ["history", "gray"],
        blockDelivery: ["ban", "red"], blockResponse: ["ban", "red"],
        blockNewMessageNotification: ["belloff", "red"], blockNewOrderNotification: ["belloff", "red"],
        blockCommandNotification: ["belloff", "red"],
        waitReply: ["clock", "amber"], badReviewAlert: ["star", "red"], watchdog: ["shield", "green"], quietHours: ["belloff", "violet"],
    };
    const fieldVal = (i, o) => ((i.fields || []).find((f) => f.option === o) || {}).value;
    const SETTING_PREVIEW = {
        waitReply: (i) => `Напомнить, если не ответили за ${fieldVal(i, "waitReplyMinutes")} мин`,
        autoTicket: (i) => `Через ${fieldVal(i, "autoTicketHours")} ч после оплаты · до ${fieldVal(i, "autoTicketMax")} заказов в обращении`,
        watchdog: (i) => `Сообщить, если нет связи дольше ${fieldVal(i, "watchdogMinutes")} мин`,
        quietHours: (i) => `С ${fieldVal(i, "quietFrom")} до ${fieldVal(i, "quietTo")} · ${fieldVal(i, "quietMode") === "hold" ? "копить до утра" : "без звука"}`,
        dailyReport: (i) => `Каждый день в ${fieldVal(i, "dailyReportTime") || "21:00"}`,
        confirmReminder: (i) => {
            const h = fieldVal(i, "confirmReminderHours");
            const t = String(fieldVal(i, "confirmReminderText") || "").replace(/\s+/g, " ").trim();
            return `Через ${h} ч · ${t ? `«${t.length > 52 ? t.slice(0, 52) + "…" : t}»` : "текст не задан"}`;
        },
    };

    function personalizationGroup() {
        const design = getDesign();
        const themePref = getThemePref();
        const bg = getBg();
        const font = getFont();
        const dark = root.dataset.theme === "dark";
        const accent = getAccent();
        const bgRow = design !== "classic" ? `
                <div class="field" id="pers-bg-field">
                    <label>Фон</label>
                    <div class="bg-picker-grid" id="pers-bg-grid">
                        ${CP_BGS.map((b, idx) => `
                            <button type="button" class="bg-choice ${b.id === bg ? "active" : ""}" data-bg-choice="${b.id}">
                                <div class="bg-choice-thumb">${bgSvgFor(b.id, dark, "setbg" + idx, accent)}</div>
                                <div style="min-width:0">
                                    <div class="bg-choice-t">${esc(b.name)}</div>
                                    <div class="bg-choice-s">${esc(b.note)}</div>
                                </div>
                            </button>`).join("")}
                    </div>
                </div>` : "";
        return `<div class="grp">
            ${sectionHead("Персонализация")}
            <div class="list">
                <div class="field">
                    <label>Дизайн</label>
                    <div class="segmented" id="seg-design">
                        <button type="button" data-design-pick="aero" class="${design === "aero" ? "active" : ""}">Aero Синий</button>
                        <button type="button" data-design-pick="aero-red" class="${design === "aero-red" ? "active" : ""}">Aero Кардинал</button>
                        <button type="button" data-design-pick="classic" class="${design === "classic" ? "active" : ""}">Классика</button>
                    </div>
                </div>
                <div class="field">
                    <label>Тема</label>
                    <div class="segmented" id="seg-theme">
                        <button type="button" data-theme-pick="auto" class="${themePref === "auto" ? "active" : ""}">Авто</button>
                        <button type="button" data-theme-pick="light" class="${themePref === "light" ? "active" : ""}">Светлая</button>
                        <button type="button" data-theme-pick="dark" class="${themePref === "dark" ? "active" : ""}">Тёмная</button>
                    </div>
                </div>
                ${bgRow}
                <button class="item clickable" id="open-fonts">
                    <div class="ic tint-blue">${icon("sparkle")}</div>
                    <div class="body"><div class="t">Шрифт</div><div class="s" id="pers-font-sub">${esc(font)} · 12 округлых и классический</div></div>
                    <div class="chev">${icon("chevron")}</div>
                </button>
            </div></div>`;
    }

    function openFontGallery() {
        haptic();
        preloadAllFonts();
        const cur = getFont();
        const groups = [...new Set(CP_FONTS.map((f) => f.group))];
        const body = groups.map((g) => {
            const items = CP_FONTS.filter((f) => f.group === g);
            return `<div class="font-gallery-group">${esc(g)}</div>
                <div class="font-gallery-grid">
                    ${items.map((f) => `
                        <button type="button" class="font-opt ${f.id === cur ? "active" : ""}" data-font-pick="${esc(f.id)}">
                            <div class="f-top">
                                <span class="f-name" style="font-family:'${esc(f.id)}',sans-serif">${esc(f.id)}</span>
                                <span class="f-tag">${esc(f.tag)}</span>
                            </div>
                            <div class="f-sample" style="font-family:'${esc(f.id)}',sans-serif">Добрый вечер · 48 620 ₽</div>
                            <div class="f-note">${esc(f.note)}</div>
                        </button>`).join("")}
                </div>`;
        }).join("");

        const sh = openSheet(`
            <div class="detail">
                <div class="head">
                    <div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("sparkle")}</div>
                    <div style="flex:1;min-width:0"><div class="title">Шрифт интерфейса</div><div class="sub">Нажмите на любой — применится сразу</div></div>
                </div>
                ${body}
            </div>`);

        sh.querySelectorAll("[data-font-pick]").forEach((btn) => btn.addEventListener("click", () => {
            const picked = btn.dataset.fontPick;
            haptic("light");
            setFont(picked);
            sh.querySelectorAll("[data-font-pick]").forEach((b) => b.classList.toggle("active", b.dataset.fontPick === picked));
            const sub = $("pers-font-sub");
            if (sub) sub.textContent = `${picked} · 12 округлых и классический`;
            toast(`Шрифт: ${picked}`);
        }));
    }

    function bindPersonalization() {
        $view.querySelectorAll("[data-design-pick]").forEach((b) => b.addEventListener("click", () => {
            const val = b.dataset.designPick;
            if (val === getDesign()) return;
            haptic();
            setDesign(val);
            const names = { aero: "Aero Синий", "aero-red": "Aero Кардинал", classic: "Классика" };
            toast(`Дизайн: ${names[val] || val}`);
        }));
        $view.querySelectorAll("[data-theme-pick]").forEach((b) => b.addEventListener("click", () => {
            const val = b.dataset.themePick;
            haptic("light");
            setThemePref(val);
            $view.querySelectorAll("[data-theme-pick]").forEach((x) => x.classList.toggle("active", x.dataset.themePick === val));
            positionSegThumb($("seg-theme"));
            const bgGrid = $("pers-bg-grid");
            if (bgGrid) {
                const dark = root.dataset.theme === "dark";
                const curBg = getBg();
                const accent = getAccent();
                bgGrid.innerHTML = CP_BGS.map((item, idx) => `
                    <button type="button" class="bg-choice ${item.id === curBg ? "active" : ""}" data-bg-choice="${item.id}">
                        <div class="bg-choice-thumb">${bgSvgFor(item.id, dark, "setbg" + idx, accent)}</div>
                        <div style="min-width:0"><div class="bg-choice-t">${esc(item.name)}</div><div class="bg-choice-s">${esc(item.note)}</div></div>
                    </button>`).join("");
                bindBgChoices();
            }
        }));
        function bindBgChoices() {
            $view.querySelectorAll("[data-bg-choice]").forEach((b) => b.addEventListener("click", () => {
                const val = b.dataset.bgChoice;
                haptic("light");
                setBg(val);
                $view.querySelectorAll("[data-bg-choice]").forEach((x) => x.classList.toggle("active", x.dataset.bgChoice === val));
                const found = CP_BGS.find((x) => x.id === val);
                if (found) toast(`Фон: ${found.name}`);
            }));
        }
        bindBgChoices();
        const of = $("open-fonts");
        if (of) of.addEventListener("click", openFontGallery);
    }

    function viewGroup() {
        const mode = getMode();
        const seg = [["auto", "Авто", "auto"], ["mobile", "Мобильный", "phone"], ["desktop", "Панель", "monitor"]];
        const rows = [];
        if (inTelegram) rows.push(`
            <button class="item clickable" id="set-browser">
                <div class="ic tint-blue">${icon("monitor")}</div>
                <div class="body"><div class="t">Открыть в браузере</div><div class="s">Вход по одноразовой ссылке, без пароля</div></div>
                <div class="chev">${icon("external")}</div>
            </button>`);
        if (desktopPlatform && canFullscreen) rows.push(`
            <button class="item clickable" id="set-full">
                <div class="ic tint-violet">${icon("maximize")}</div>
                <div class="body"><div class="t">Развернуть окно</div><div class="s">В широком окне включится Панель</div></div>
                <div class="chev">${icon("chevron")}</div>
            </button>`);
        if (!inTelegram) rows.push(`
            <button class="item clickable" id="set-logout">
                <div class="ic tint-red">${icon("logout")}</div>
                <div class="body"><div class="t">Выйти</div><div class="s">Завершить сессию в этом браузере</div></div>
            </button>`);
        return `<div class="grp">
            ${sectionHead("Вид приложения")}
            <div class="list">
                <div class="field">
                    <div class="segmented" id="seg-mode">${seg.map(([v, l, ic]) => `<button data-mode="${v}" class="${v === mode ? "active" : ""}" style="display:flex;align-items:center;justify-content:center;gap:6px">${icon(ic)}${l}</button>`).join("")}</div>
                    <div class="hint">«Авто» — Панель в широком окне, мобильный вид — в узком.</div>
                </div>
                ${rows.join("")}
            </div></div>`;
    }

    let settingsTab = "trade";
    let settingsQuery = "";
    let reviewsFolded = null;

    const SETTING_DEPS = {
        "Greetings.onlyNewChats": { parent: "Greetings.sendGreetings", label: "Приветствие" },
        "FunPay.multiDelivery": { parent: "FunPay.autoDelivery", label: "Автовыдача" },
    };

    const SETTINGS_PRESETS = [
        {
            id: "basic",
            title: "Базовый магазин",
            desc: "Автоподнятие, автовыдача, восстановление, сторож и плохие отзывы",
            icon: "shield", tint: "green",
            values: {
                "FunPay.autoRaise": true, "FunPay.autoDelivery": true,
                "FunPay.autoRestore": true, "FunPay.autoDisable": true,
                "CardinalPlus.watchdog": true, "CardinalPlus.badReviewAlert": true,
            },
        },
        {
            id: "autopilot",
            title: "Полный автопилот",
            desc: "Базовый + автоответчик, напоминания, тикеты и отчёт за день",
            icon: "sparkle", tint: "blue",
            values: {
                "FunPay.autoRaise": true, "FunPay.autoResponse": true,
                "FunPay.autoDelivery": true, "FunPay.autoRestore": true, "FunPay.autoDisable": true,
                "CardinalPlus.confirmReminder": true, "CardinalPlus.autoTicket": true,
                "CardinalPlus.waitReply": true, "CardinalPlus.badReviewAlert": true,
                "CardinalPlus.watchdog": true, "CardinalPlus.dailyReport": true,
            },
        },
        {
            id: "manual",
            title: "Всё вручную",
            desc: "Выключить автодействия бота, оставить только сторож связи",
            icon: "pause", tint: "amber",
            values: {
                "FunPay.autoRaise": false, "FunPay.autoResponse": false, "FunPay.autoDelivery": false,
                "Greetings.sendGreetings": false, "CardinalPlus.confirmReminder": false,
                "CardinalPlus.autoTicket": false, "CardinalPlus.watchdog": true,
            },
        },
    ];

    async function renderSettings(_, alive) {
        paint(pageHead("Настройки") + sk(42, 12, 14) + sk(36, 14, 12) + sk(260) + sk(200));
        let d, bl;
        try { [d, bl] = await Promise.all([api("/api/settings"), api("/api/blacklist")]); }
        catch (e) { if (alive()) paint(pageHead("Настройки") + errorBox(e)); return; }
        if (!alive()) return;

        // Индексируем все опции и переносим техническую опцию oldMsgGetMode в «Систему → Дополнительно»
        const byKey = {};
        let oldMsgItem = null;
        const normalizedGroups = [];
        for (const g of d.groups || []) {
            const items = [];
            for (const i of g.items || []) {
                const key = `${i.section}.${i.option}`;
                byKey[key] = i;
                if (key === "FunPay.oldMsgGetMode") { oldMsgItem = i; continue; }
                items.push(i);
            }
            if (items.length) normalizedGroups.push({ title: g.title, items });
        }
        if (oldMsgItem) normalizedGroups.push({ title: "Дополнительно", items: [oldMsgItem], advanced: true });

        const tabForGroup = (g) => {
            if (g.advanced) return "system";
            const sec = g.items[0]?.section;
            if (sec === "BlockList") return "guard";
            if (g.title === "Контроль и уведомления" || g.title === "Отчёты") return "alerts";
            return "trade";
        };
        const isReviewGroup = (g) => g.items[0]?.section === "ReviewReply";

        const needsText = (i) => !!i.value && (i.fields || []).some((f) => f.type === "textarea" && !String(f.value || "").trim());
        const preview = (i) => {
            const dep = SETTING_DEPS[`${i.section}.${i.option}`];
            if (dep && byKey[dep.parent] && !byKey[dep.parent].value) return `Заработает, когда включено «${dep.label}»`;
            if (SETTING_PREVIEW[i.option]) return SETTING_PREVIEW[i.option](i);
            const t = (i.fields || []).find((f) => f.type === "textarea");
            if (!t) return i.hint;
            const v = String(t.value || "").replace(/\s+/g, " ").trim();
            return v ? `«${v.length > 70 ? v.slice(0, 70) + "…" : v}»` : "Текст не задан — нажмите «Настроить»";
        };

        const computeIssues = () => {
            const issues = [];
            for (const item of Object.values(byKey)) {
                if (needsText(item)) {
                    issues.push({
                        kind: "text", key: `${item.section}.${item.option}`,
                        text: `«${item.label}» включено, но текст сообщения пустой`,
                        btn: "Задать текст",
                    });
                }
            }
            if (byKey["FunPay.oldMsgGetMode"]?.value) {
                issues.push({
                    kind: "disable", key: "FunPay.oldMsgGetMode",
                    text: "Включён «Старый режим сообщений» — плагины могут не получать чаты",
                    btn: "Выключить",
                });
            }
            for (const [key, dep] of Object.entries(SETTING_DEPS)) {
                if (byKey[key]?.value && byKey[dep.parent] && !byKey[dep.parent].value) {
                    issues.push({
                        kind: "enable", key: dep.parent,
                        text: `«${byKey[key].label}» включено, но «${dep.label}» выключено`,
                        btn: `Включить «${dep.label}»`,
                    });
                }
            }
            return issues;
        };

        let updInfo = null;
        const updText = () => {
            if (!updInfo) return "Проверить, есть ли новая версия";
            return updInfo.available
                ? `<span class="upd-new">Доступна версия ${esc(updInfo.latest.version)}</span> · у вас ${esc(updInfo.version)}`
                : `Версия ${esc(updInfo.version)}${updInfo.configured ? " · проверить новую" : ""}`;
        };

        const SET_TABS = [
            ["trade", "Торговля и бот", "sparkle"],
            ["alerts", "Уведомления", "tg"],
            ["guard", "Защита", "shield"],
            ["system", "Система", "sliders"],
            ["appearance", "Внешний вид", "monitor"],
        ];

        paint(`${pageHead("Настройки", "Изменения применяются сразу", `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="btn-sm ${state.afk && state.afk.active ? "primary" : ""}" id="set-top-afk">${icon("pause")}<span>${state.afk && state.afk.active ? "Отошёл · вкл" : "Отошёл"}</span></button><button type="button" class="btn-sm" id="set-top-doc">${icon("shield")}<span>Диагностика</span></button><button type="button" class="btn-sm" id="set-top-logs">${icon("file")}<span>Логи</span></button><button type="button" class="btn-sm" id="set-top-sfx">${icon("bell")}<span>Звуки</span></button></div>`)}
            <div class="set-top">
                <label class="search">${icon("search")}<input id="set-q" type="search" placeholder="Найти настройку: автовыдача, тикет, тихие часы, логи, звуки…" value="${esc(settingsQuery)}" autocomplete="off"></label>
            </div>
            <div class="set-layout">
                <nav class="set-nav" id="set-nav" aria-label="Разделы настроек"></nav>
                <div class="set-main" id="set-content"></div>
            </div>`);

        const navEl = $("set-nav");
        const contentEl = $("set-content");
        const topAfk = $("set-top-afk");
        if (topAfk) topAfk.addEventListener("click", () => { haptic("light"); openAfkSheet(); });
        const topDoc = $("set-top-doc");
        if (topDoc) topDoc.addEventListener("click", () => { haptic("light"); openDoctorSheet(); });
        const topLogs = $("set-top-logs");
        if (topLogs) topLogs.addEventListener("click", () => { haptic("light"); push({ type: "logs" }); });
        const topSfx = $("set-top-sfx");
        if (topSfx) topSfx.addEventListener("click", () => openAlertSettings(() => { const s = $("al-sub"); if (s) s.textContent = alertSub(); }));

        const renderToggleRow = (i) => {
            const key = `${i.section}.${i.option}`;
            const [ic, tint] = SETTING_ICONS[i.option] || (i.section === "ReviewReply" ? ["star", "amber"] : ["sparkle", "gray"]);
            const editable = (i.fields || []).length > 0;
            const warn = needsText(i);
            const dep = SETTING_DEPS[key];
            const depOff = (dep && byKey[dep.parent] && !byKey[dep.parent].value) || (i.section === "BlockList" && bl.users.length === 0);
            const isChild = !!dep;
            const sub = preview(i);
            const advBadge = key === "FunPay.oldMsgGetMode" ? ` <span class="badge warn plain" style="margin-left:6px">Для опытных</span>` : "";
            const editPill = editable
                ? `<span class="set-edit-pill ${warn ? "warn" : ""}">${icon(warn ? "alert" : "pencil")}<span>${warn ? "Задайте текст" : "Настроить"}</span></span>`
                : "";
            return `<div class="item ${editable ? "clickable" : ""} ${depOff ? "is-dep" : ""} ${isChild ? "is-dep-child" : ""}" ${editable ? `data-edit="${esc(key)}" role="button"` : ""}>
                <div class="ic tint-${tint}">${icon(ic)}</div>
                <div class="body"><div class="t">${esc(i.label)}${advBadge}</div>${sub ? `<div class="s" data-prev="${esc(key)}">${esc(sub)}</div>` : ""}</div>
                ${editPill}
                <span data-stop>${sw(`data-s="${esc(i.section)}" data-o="${esc(i.option)}"`, i.value)}</span>
            </div>`;
        };

        const renderGroupBlock = (g, q) => {
            const isBl = g.items[0]?.section === "BlockList";
            const items = q ? g.items.filter((i) => `${i.label} ${i.hint || ""} ${g.title} ${preview(i) || ""}`.toLowerCase().includes(q)) : g.items;
            const blMatch = isBl && (!q || "чёрный список пользователей покупатели чс блокировка".includes(q));
            if (!items.length && !blMatch) return "";

            const onCnt = g.items.filter((x) => x.value).length;
            const cntBadge = `<span class="set-cnt ${onCnt ? "on" : ""}">${onCnt} из ${g.items.length} вкл.</span>`;
            const blRow = blMatch ? `
                <button class="item clickable" id="open-bl">
                    <div class="ic tint-red">${icon("users")}</div>
                    <div class="body"><div class="t">Список пользователей</div><div class="s">${bl.users.length ? `${bl.users.length} ${plural(bl.users.length, "покупатель", "покупателя", "покупателей")} · ограничения ниже действуют на них` : "Пока пусто — добавьте ник, чтобы ограничения ниже заработали"}</div></div>
                    <div class="chev">${icon("chevron")}</div>
                </button>` : "";

            if (isReviewGroup(g) && !q) {
                const folded = reviewsFolded === null ? onCnt === 0 : reviewsFolded;
                return `<div class="grp ${folded ? "folded" : ""}" id="grp-reviews">
                    <button type="button" class="set-fold-head" id="toggle-reviews" aria-expanded="${!folded}">
                        <h3>${esc(g.title)}</h3>
                        <span class="r">${cntBadge}<span class="chev">${icon("chevron")}</span></span>
                    </button>
                    <div class="set-fold-preview" id="preview-reviews">
                        <span>Автоответы на оценки от 1 ★ до 5 ★ — нажмите, чтобы развернуть</span>
                        ${icon("chevron")}
                    </div>
                    <div class="list">${items.map(renderToggleRow).join("")}</div>
                </div>`;
            }

            return `<div class="grp">
                ${sectionHead(g.title, cntBadge)}
                <div class="list">${blRow}${items.map(renderToggleRow).join("")}</div>
            </div>`;
        };

        const renderStaticGroup = (title, rows, q) => {
            const matched = q ? rows.filter((r) => `${title} ${r.kw}`.toLowerCase().includes(q)) : rows;
            if (!matched.length) return "";
            return `<div class="grp">${sectionHead(title)}<div class="list">${matched.map((r) => r.html).join("")}</div></div>`;
        };

        const alertSub = () => `${getUiSoundOn() ? "Интерактив вкл" : "Интерактив выкл"} · ${getSoundOn() ? "Сигналы вкл" : "Сигналы выкл"}${getPushOn() ? " · Push" : ""}`;
        const staticBlocks = {
            tg: [
                {
                    kw: "уведомления telegram телеграм заказы сообщения отзывы звук",
                    html: `<button class="item clickable" id="open-notif"><div class="ic tint-blue">${icon("tg")}</div><div class="body"><div class="t">Уведомления в Telegram</div><div class="s">Что присылать: заказы, сообщения, отзывы…</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
                {
                    kw: "звук уведомления браузер push оповещения сигнал",
                    html: `<button class="item clickable" id="open-alerts"><div class="ic tint-teal">${icon("bell")}</div><div class="body"><div class="t">Звук и уведомления в браузере</div><div class="s" id="al-sub">${alertSub()}</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
            ],
            plus: [
                {
                    kw: "здоровье системы диагностика пинг funpay telegram cpu ram doctor",
                    html: `<button class="item clickable" id="open-doctor"><div class="ic tint-green">${icon("shield")}</div><div class="body"><div class="t">Здоровье системы</div><div class="s">Пинг FunPay и Telegram, туннель, CPU и память</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
                {
                    kw: "обновление версия github скачать cardinal plus",
                    html: `<button class="item clickable" id="open-update"><div class="ic tint-brand">${icon("refresh")}</div><div class="body"><div class="t">Обновление</div><div class="s" id="upd-sub">${updText()}</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
                {
                    kw: "рестарт перезапуск перезагрузить cardinal",
                    html: `<button class="item clickable" id="open-restart"><div class="ic tint-red">${icon("power")}</div><div class="body"><div class="t">Рестарт</div><div class="s">Перезапустить Cardinal — около 30 секунд</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
            ],
            data: [
                {
                    kw: "резервная копия бэкап backup восстановить сохранить файл",
                    html: `<button class="item clickable" id="open-backup"><div class="ic tint-green">${icon("shield")}</div><div class="body"><div class="t">Резервная копия</div><div class="s">Сохранить всё одним файлом или восстановить</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
                {
                    kw: "живые логи консоль ошибки debug warn log скачать",
                    html: `<button class="item clickable" id="open-logs"><div class="ic tint-red">${icon("file")}</div><div class="body"><div class="t">Живые логи Cardinal</div><div class="s">Поток событий, ошибки и поиск по логу</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
                {
                    kw: "журнал действий аудит история изменений логи",
                    html: `<button class="item clickable" id="open-audit"><div class="ic tint-gray">${icon("history")}</div><div class="body"><div class="t">Журнал действий</div><div class="s">Что и когда менялось в приложении</div></div><div class="chev">${icon("chevron")}</div></button>`,
                },
            ],
        };

        const renderPresetsBlock = () => {
            const cards = SETTINGS_PRESETS.map((p) => {
                const entries = Object.entries(p.values).filter(([k]) => byKey[k]);
                const active = entries.length > 0 && entries.every(([k, v]) => !!byKey[k].value === v);
                return `<button type="button" class="preset-card ${active ? "active" : ""}" data-preset="${p.id}">
                    <div class="pt"><span class="ic tint-${p.tint}">${icon(p.icon)}</span><span>${esc(p.title)}</span>${active ? `<span class="p-act">Активен</span>` : ""}</div>
                    <div class="ps">${esc(p.desc)}</div>
                </button>`;
            }).join("");
            return `<div class="grp">${sectionHead("Быстрая настройка", `<span class="set-cnt">пресеты в 1 клик</span>`)}<div class="set-presets">${cards}</div></div>`;
        };

        const renderIssuesBlock = (issues) => {
            if (!issues.length) return "";
            return `<div class="set-check-box" id="set-issues">
                <div class="set-check-h">${icon("alert")}<span>Есть что проверить (${issues.length})</span></div>
                ${issues.map((it, idx) => `<div class="set-check-row">
                    <span>${esc(it.text)}</span>
                    <button type="button" class="btn-sm" data-fix="${idx}">${esc(it.btn)}</button>
                </div>`).join("")}
            </div>`;
        };

        const renderNav = (issues) => {
            const q = settingsQuery.trim();
            const counts = {};
            for (const [id] of SET_TABS) counts[id] = { on: 0, total: 0 };
            for (const g of normalizedGroups) {
                const t = tabForGroup(g);
                counts[t].total += g.items.length;
                counts[t].on += g.items.filter((x) => x.value).length;
            }
            const tradeWarn = issues.some((x) => x.key !== "FunPay.oldMsgGetMode");
            const sysWarn = issues.some((x) => x.key === "FunPay.oldMsgGetMode");
            navEl.innerHTML = SET_TABS.map(([id, label, ic]) => {
                const c = counts[id];
                const meta = id === "guard"
                    ? `<span class="st-meta">${bl.users.length}</span>`
                    : (c.total ? `<span class="st-meta">${c.on}/${c.total}</span>` : "");
                const dot = ((id === "trade" && tradeWarn) || (id === "system" && sysWarn)) ? `<span class="st-dot" title="Есть незавершённая настройка"></span>` : "";
                return `<button type="button" class="set-tab ${!q && settingsTab === id ? "active" : ""}" data-stab="${id}">${icon(ic)}<span>${esc(label)}</span>${dot}${meta}</button>`;
            }).join("");
            navEl.querySelectorAll("[data-stab]").forEach((b) => b.addEventListener("click", () => {
                settingsTab = b.dataset.stab;
                if (settingsQuery) { settingsQuery = ""; $("set-q").value = ""; }
                haptic("light");
                drawSettings();
            }));
        };

        const applyPreset = (presetId) => {
            const p = SETTINGS_PRESETS.find((x) => x.id === presetId);
            if (!p) return;
            const changes = Object.entries(p.values)
                .filter(([k, v]) => byKey[k] && !!byKey[k].value !== v)
                .map(([k, v]) => ({ item: byKey[k], value: v }));
            if (!changes.length) { toast(`Пресет «${p.title}» уже активен`); return; }
            const rows = changes.map((c) => `<div class="preset-diff-row"><span>${esc(c.item.label)}</span><span class="${c.value ? "b-on" : "b-off"}">${c.value ? "Включить" : "Выключить"}</span></div>`).join("");
            const sh = openSheet(`<div class="detail">
                <div class="head">
                    <div class="ic tint-${p.tint}" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon(p.icon)}</div>
                    <div style="flex:1;min-width:0"><div class="title">${esc(p.title)}</div><div class="sub">${esc(p.desc)}</div></div>
                </div>
                <div class="preset-diff">${rows}</div>
                <div style="display:flex;gap:8px">
                    <button type="button" class="btn secondary" id="pr-cancel" style="margin:0">Отмена</button>
                    <button type="button" class="btn" id="pr-apply" style="margin:0">${icon("check")}Применить</button>
                </div>
            </div>`);
            sh.querySelector("#pr-cancel").addEventListener("click", () => closeSheet());
            sh.querySelector("#pr-apply").addEventListener("click", async (e) => {
                const btn = e.currentTarget;
                btn.disabled = true;
                haptic("medium");
                let ok = 0;
                for (const c of changes) {
                    try {
                        const r = await api("/api/settings", { method: "POST", body: { section: c.item.section, option: c.item.option, value: c.value } });
                        c.item.value = r.value;
                        ok++;
                    } catch (err) { toast(`${c.item.label}: ${err.message}`, "err"); }
                }
                closeSheet();
                if (ok) { notify("success"); toast(`Применено: ${p.title}`); }
                drawSettings();
            });
        };

        const drawSettings = () => {
            const q = settingsQuery.trim().toLowerCase();
            const issues = computeIssues();
            renderNav(issues);

            const parts = [];
            if (q) {
                for (const g of normalizedGroups) {
                    const b = renderGroupBlock(g, q);
                    if (b) parts.push(b);
                }
                const sTg = renderStaticGroup("Telegram", staticBlocks.tg, q); if (sTg) parts.push(sTg);
                const sData = renderStaticGroup("Данные", staticBlocks.data, q); if (sData) parts.push(sData);
                const sPlus = renderStaticGroup("Cardinal Plus", staticBlocks.plus, q); if (sPlus) parts.push(sPlus);
                if ("персонализация дизайн тема светлая тёмная авто фон волны призмы сетка шрифт aero классика кардинал".includes(q) || q.split(/\s+/).some((w) => w.length > 2 && "персонализация дизайн тема светлая тёмная фон шрифт aero классика кардинал".includes(w))) {
                    parts.push(personalizationGroup());
                }
                if ("вид приложения мобильный панель браузер развернуть окно выйти сессия".includes(q) || q.split(/\s+/).some((w) => w.length > 2 && "вид приложения мобильный панель браузер выйти".includes(w))) {
                    parts.push(viewGroup());
                }
                contentEl.innerHTML = `
                    <div class="set-search-bar">
                        <span>Результаты поиска по всем разделам</span>
                        <button type="button" class="lots-reset-link" id="set-q-clear">Сбросить поиск</button>
                    </div>
                    ${parts.length ? parts.join("") : emptyBox("search", "Ничего не нашлось", "Попробуйте другое слово, например: автовыдача, тикет, шрифт")}`;
            } else if (settingsTab === "trade") {
                if (issues.length) parts.push(renderIssuesBlock(issues));
                parts.push(renderPresetsBlock());
                for (const g of normalizedGroups.filter((x) => tabForGroup(x) === "trade")) parts.push(renderGroupBlock(g, ""));
                parts.push(`<div class="note">Пункты с кнопкой «Настроить» открываются по нажатию — там тексты сообщений и таймеры. Автоответы на команды, автовыдачу и прокси пока можно настроить через бота — команда <code>/menu</code>.</div>`);
                contentEl.innerHTML = parts.join("");
            } else if (settingsTab === "alerts") {
                for (const g of normalizedGroups.filter((x) => tabForGroup(x) === "alerts")) parts.push(renderGroupBlock(g, ""));
                parts.push(renderStaticGroup("Telegram", staticBlocks.tg, ""));
                contentEl.innerHTML = parts.join("");
            } else if (settingsTab === "guard") {
                for (const g of normalizedGroups.filter((x) => tabForGroup(x) === "guard")) parts.push(renderGroupBlock(g, ""));
                contentEl.innerHTML = parts.join("");
            } else if (settingsTab === "system") {
                parts.push(renderStaticGroup("Cardinal Plus", staticBlocks.plus, ""));
                parts.push(renderStaticGroup("Данные", staticBlocks.data, ""));
                for (const g of normalizedGroups.filter((x) => tabForGroup(x) === "system")) parts.push(renderGroupBlock(g, ""));
                contentEl.innerHTML = parts.join("");
            } else if (settingsTab === "appearance") {
                parts.push(personalizationGroup());
                parts.push(viewGroup());
                contentEl.innerHTML = parts.join("");
            }

            // Привязка обработчиков в текущей вкладке
            bindPersonalization();
            initAeroSegs(contentEl);

            const clr = $("set-q-clear");
            if (clr) clr.addEventListener("click", () => { settingsQuery = ""; $("set-q").value = ""; haptic("light"); drawSettings(); });
            const tr = $("toggle-reviews");
            const pr = $("preview-reviews");
            const toggleRev = () => {
                const grp = $("grp-reviews");
                if (!grp) return;
                reviewsFolded = !grp.classList.contains("folded");
                grp.classList.toggle("folded", reviewsFolded);
                if (tr) tr.setAttribute("aria-expanded", String(!reviewsFolded));
                haptic("light");
            };
            if (tr) tr.addEventListener("click", toggleRev);
            if (pr) pr.addEventListener("click", toggleRev);

            contentEl.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => applyPreset(b.dataset.preset)));
            contentEl.querySelectorAll("[data-fix]").forEach((b) => b.addEventListener("click", async () => {
                const it = issues[+b.dataset.fix];
                if (!it) return;
                const item = byKey[it.key];
                if (!item) return;
                if (it.kind === "text") {
                    openTextEditor(item, drawSettings);
                } else {
                    const nextVal = it.kind === "enable";
                    b.disabled = true;
                    try {
                        const r = await api("/api/settings", { method: "POST", body: { section: item.section, option: item.option, value: nextVal } });
                        item.value = r.value;
                        toast(nextVal ? `Включено: ${item.label}` : `Выключено: ${item.label}`);
                        drawSettings();
                    } catch (e) { toast(e.message, "err"); b.disabled = false; }
                }
            }));

            const onNotif = $("open-notif"); if (onNotif) onNotif.addEventListener("click", openNotifications);
            const onAlerts = $("open-alerts"); if (onAlerts) onAlerts.addEventListener("click", () => openAlertSettings(() => { const s = $("al-sub"); if (s) s.textContent = alertSub(); }));
            const onDoc = $("open-doctor"); if (onDoc) onDoc.addEventListener("click", () => { haptic("light"); openDoctorSheet(); });
            const onUpd = $("open-update"); if (onUpd) onUpd.addEventListener("click", updateSheet);
            const onRes = $("open-restart"); if (onRes) onRes.addEventListener("click", restartSheet);
            const onBak = $("open-backup"); if (onBak) onBak.addEventListener("click", backupSheet);
            const onLogs = $("open-logs"); if (onLogs) onLogs.addEventListener("click", () => { haptic(); push({ type: "logs" }); });
            const onAud = $("open-audit"); if (onAud) onAud.addEventListener("click", () => { haptic(); push({ type: "audit" }); });
            const onBl = $("open-bl"); if (onBl) onBl.addEventListener("click", () => { haptic(); push({ type: "blacklist" }); });
            const sb = $("set-browser"); if (sb) sb.addEventListener("click", openInBrowser);
            const sf = $("set-full"); if (sf) sf.addEventListener("click", goFullscreen);
            const sl = $("set-logout"); if (sl) sl.addEventListener("click", logout);

            contentEl.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
                haptic();
                setMode(b.dataset.mode);
                if (b.dataset.mode === "desktop" && !isDesktop()) toast("Окно слишком узкое — откройте в браузере или разверните", "err");
            }));

            contentEl.querySelectorAll("input[data-s]").forEach((inp) => inp.addEventListener("change", async () => {
                await saveToggle(inp);
                const item = byKey[`${inp.dataset.s}.${inp.dataset.o}`];
                if (item) item.value = inp.checked;
                drawSettings();
            }));
            contentEl.querySelectorAll("[data-edit]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-stop]")) return;
                const item = byKey[el.dataset.edit];
                openTextEditor(item, drawSettings);
            }));
        };

        $("set-q").addEventListener("input", (e) => { settingsQuery = e.target.value; drawSettings(); });
        drawSettings();

        api("/api/plus/update").then((u) => {
            if (!alive()) return;
            updInfo = u;
            const s = $("upd-sub");
            if (s) s.innerHTML = updText();
        }).catch(() => {});
    }

    async function saveToggle(inp) {
        if (inp.dataset.s === "FunPay" && inp.dataset.o === "oldMsgGetMode" && inp.checked &&
            !(await confirmDialog("Включить старый режим сообщений? Плагины (например, Steam Guard Sender) перестанут получать сообщения покупателей, а уведомления о сообщениях будут приходить только по непрочитанным чатам."))) {
            inp.checked = false;
            return;
        }
        haptic("medium");
        inp.disabled = true;
        try {
            const r = await api("/api/settings", { method: "POST", body: { section: inp.dataset.s, option: inp.dataset.o, value: inp.checked } });
            inp.checked = r.value;
        } catch (e) { inp.checked = !inp.checked; toast(e.message, "err"); notify("error"); }
        finally { inp.disabled = false; }
    }

    /** Окно редактирования текстов (приветствие, ответ на подтверждение, ответы на отзывы). */
    function openTextEditor(item, onChange) {
        haptic();
        const [ic, tint] = SETTING_ICONS[item.option] || ["star", "amber"];
        const fieldsHtml = item.fields.map((f, idx) => {
            const vars = (f.vars || []).length ? `<div class="vars">${f.vars.map(([v, desc]) =>
                `<button class="var" type="button" data-ins="${esc(v)}" data-target="ed-${idx}" title="${esc(desc)}"><code>${esc(v)}</code><span>${esc(desc)}</span></button>`).join("")}</div>` : "";
            if (f.type === "button") {
                return `<div class="field"><button class="btn secondary" type="button" data-action="${esc(f.action)}">${icon("send")}${esc(f.label)}</button></div>`;
            }
            const isTextarea = !f.type || f.type === "text" || f.type === "textarea";
            const input = f.type === "number"
                ? `<input type="number" inputmode="decimal" id="ed-${idx}" value="${esc(f.value)}" min="${f.min ?? 0}" step="any">`
                : f.type === "time"
                ? `<input type="time" id="ed-${idx}" value="${esc(f.value)}" class="time-in">`
                : f.type === "select"
                ? `<select id="ed-${idx}">${(f.options || []).map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(f.value) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`
                : `<textarea id="ed-${idx}" rows="6" placeholder="Например: Привет, $username! Спасибо, что написали.">${esc(f.value)}</textarea>`;
            const prev = isTextarea ? `<div class="tpl-preview" id="ed-prev-${idx}">${tplPreviewHtml(f.value)}</div>` : "";
            return `<div class="field"><label for="ed-${idx}">${esc(f.label)}</label>${input}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ""}${vars ? `<div class="hint" style="margin-top:10px">Нажмите, чтобы вставить переменную:</div>${vars}` : ""}${prev}</div>`;
        }).join("");

        const sh = openSheet(`
            <div class="detail">
                <div class="head">
                    <div class="ic tint-${tint}" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon(ic)}</div>
                    <div style="flex:1;min-width:0"><div class="title">${esc(item.label)}</div><div class="sub">${esc(item.hint || "Изменения применяются сразу после сохранения")}</div></div>
                </div>
                <div class="list" style="margin-bottom:10px">
                    <div class="item no-icon"><div class="body"><div class="t">Включено</div></div>${sw('id="ed-toggle"', item.value)}</div>
                </div>
                <div class="list">${fieldsHtml}</div>
                <div style="margin-top:14px"><button class="btn" id="ed-save">${icon("check")}Сохранить</button></div>
            </div>`);

        const tgl = sh.querySelector("#ed-toggle");
        tgl.dataset.s = item.section;
        tgl.dataset.o = item.option;
        tgl.addEventListener("change", async () => { await saveToggle(tgl); item.value = tgl.checked; onChange(); });

        sh.querySelectorAll("[data-action]").forEach((b) => b.addEventListener("click", async () => {
            b.disabled = true;
            try {
                if (b.dataset.action === "ticket_now" && !(await confirmDialog("Отправить в поддержку FunPay обращение по неподтверждённым заказам? По каждому заказу пишем только один раз."))) return;
                const r = await api("/api/automation/action", { method: "POST", body: { action: b.dataset.action } });
                notify("success");
                toast(r.message || (r.sent ? "Отчёт отправлен в Telegram" : "Отчёт собран, но в боте нет авторизованных пользователей"));
            } catch (e) { toast(e.message, "err"); notify("error"); }
            finally { b.disabled = false; }
        }));

        const syncEdPrev = (idx) => {
            const ta = sh.querySelector(`#ed-${idx}`);
            const pv = sh.querySelector(`#ed-prev-${idx}`);
            if (ta && pv) pv.innerHTML = tplPreviewHtml(ta.value);
        };
        item.fields.forEach((f, idx) => {
            const ta = sh.querySelector(`#ed-${idx}`);
            if (ta && sh.querySelector(`#ed-prev-${idx}`)) ta.addEventListener("input", () => syncEdPrev(idx));
        });
        sh.querySelectorAll("[data-ins]").forEach((b) => b.addEventListener("click", () => {
            const ta = sh.querySelector(`#${b.dataset.target}`);
            const v = b.dataset.ins;
            const start = ta.selectionStart ?? ta.value.length, end = ta.selectionEnd ?? ta.value.length;
            ta.setRangeText(v, start, end, "end");
            ta.focus();
            haptic("light");
            syncEdPrev(b.dataset.target.replace("ed-", ""));
        }));

        sh.querySelector("#ed-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
                for (const [idx, f] of item.fields.entries()) {
                    if (f.type === "button") continue;
                    const val = sh.querySelector(`#ed-${idx}`).value;
                    if (String(val) === String(f.value)) continue;
                    const r = await api("/api/settings/text", { method: "POST", body: { section: item.section, option: f.option, value: val } });
                    f.value = r.value;
                }
                notify("success");
                toast("Сохранено");
                onChange();
                closeSheet();
            } catch (err) { toast(err.message, "err"); notify("error"); }
            finally { btn.disabled = false; }
        });
    }

    // ================= Cardinal+: отзывы, покупатели, план, расписание, копия лота, журнал, резервная копия =================
    const starsHtml = (n, cls = "") => `<span class="stars ${cls}" title="${n} из 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? "on" : ""}">★</i>`).join("")}</span>`;
    const tsDay = (ts) => ts ? shortTime(new Date(ts * 1000).toISOString()) : "";
    const tsFull = (ts) => ts ? new Date(ts * 1000).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
    const waitLabel = (sec) => sec < 60 ? "меньше минуты" : sec < 3600 ? `${Math.floor(sec / 60)} мин` : `${Math.floor(sec / 3600)} ч ${Math.floor(sec % 3600 / 60)} мин`;
    const backLink = () => isDesktop() && stack.length ? `<button class="link-btn back-link" data-back>${icon("chevron", "flip")}Назад</button>` : "";
    document.addEventListener("click", (e) => { if (e.target.closest("[data-back]")) { haptic(); back(); } });
    const bytesToB64 = (buf) => {
        const bytes = new Uint8Array(buf);
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(s);
    };
    function downloadB64(name, b64, type = "application/octet-stream") {
        const bin = atob(b64), arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([arr], { type }));
        a.download = name;
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }
    /** Данные, которые сервер собирает в фоне (заказы за период): ждём, пока будут готовы. */
    async function loadReady(path, alive, onProgress) {
        for (;;) {
            const d = await api(path);
            if (!alive()) return null;
            if (d.ready) return d;
            if (onProgress) onProgress(d.pages || 0);
            await new Promise((r) => setTimeout(r, 1500));
            if (!alive()) return null;
        }
    }
    async function openChatByName(name, chatId) {
        const id = Number(chatId);
        if (Number.isSafeInteger(id) && id > 0) return openChatFromPlugin(id, name);
        try { if (!chatState.list) await loadChats(); } catch (e) {}
        const c = (chatState.list || []).find((x) => x.name === name);
        if (c) openChatFromPlugin(c.id, c.name);
        else toast("Чат с этим покупателем не найден среди последних", "err");
    }

    // ---------- план продаж на месяц (Главная) ----------
    const MONTHS_NOM = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
    function planBoxHtml(target) {
        if (!target) return `<button class="plan-empty" id="plan-set">${icon("trend")}<span><b>Поставить план продаж на месяц</b><br>Увидите, сколько осталось и успеваете ли</span>${icon("chevron")}</button>`;
        return `<div class="plan-card" id="plan-card"><div class="pc-h"><div class="ic tint-brand">${icon("trend")}</div><div class="grow"><div class="t">План на ${MONTHS_NOM[new Date().getMonth()]}</div><div class="s" id="plan-sub">Считаю продажи за месяц…</div></div>
            <button class="btn-sm" id="plan-set" title="Изменить план">${icon("pencil")}${isDesktop() ? "<span>Изменить</span>" : ""}</button></div><div id="plan-body">${sk(46, 0)}</div></div>`;
    }
    async function fillPlan(alive) {
        const box = $("plan-body");
        if (!box) return;
        let d;
        try { d = await loadReady("/api/plan", alive); } catch (e) { if (alive() && $("plan-body")) $("plan-body").innerHTML = `<div class="note">${esc(e.message)}</div>`; return; }
        if (!d || !$("plan-body")) return;
        const pct = Math.min(100, d.pct || 0), fpct = Math.min(100, d.forecast_pct || 0);
        const good = (d.forecast_pct || 0) >= 100;
        $("plan-sub").textContent = `${money(d.done, d.currency)} из ${money(d.target, d.currency)}`;
        $("plan-body").innerHTML = `
            <div class="pc-big"><span class="tnum">${num(d.pct || 0, 1)}%</span><span class="badge ${good ? "closed" : "paid"} plain">${good ? "успеваете" : "отстаёте от плана"}</span></div>
            <div class="pc-bar" title="Прогноз на конец месяца: ${esc(money(d.forecast, d.currency))}"><i style="width:${pct}%"></i><b style="left:${fpct}%"></b></div>
            <div class="pc-rows">
                <div><span class="k">Прогноз на конец месяца</span><span class="v tnum">${money(Math.round(d.forecast), d.currency)}</span></div>
                <div><span class="k">${d.done >= d.target ? "План выполнен" : `Чтобы успеть, в день`}</span><span class="v tnum">${d.done >= d.target ? "🎉" : money(Math.ceil(d.per_day), d.currency)}</span></div>
                <div><span class="k">Осталось дней</span><span class="v tnum">${d.days_left}</span></div>
                ${d.profit ? `<div><span class="k">Чистая прибыль за месяц</span><span class="v tnum">${money(d.profit.profit, d.currency)}</span></div>` : ""}
            </div>`;
    }
    function bindPlan(alive, target) {
        const b = $("plan-set");
        if (b) b.addEventListener("click", () => planSheet(target));
        if (target) fillPlan(alive);
    }
    function planSheet(target) {
        haptic();
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-brand" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("trend")}</div>
                <div style="flex:1;min-width:0"><div class="title">План продаж на месяц</div><div class="sub">Выручка в рублях, без возвратов</div></div></div>
            <div class="list"><div class="field"><label for="pl-v">Сколько хотите заработать за ${MONTHS_NOM[new Date().getMonth()]}, ₽</label>
                <input type="number" inputmode="decimal" id="pl-v" min="0" step="100" value="${target || ""}" placeholder="например, 50000">
                <div class="hint">0 — убрать план. Прогноз считается по темпу продаж с начала месяца.</div></div></div>
            <div style="margin-top:14px"><button class="btn" id="pl-save">${icon("check")}Сохранить</button></div></div>`);
        sh.querySelector("#pl-save").addEventListener("click", async (e) => {
            e.currentTarget.disabled = true;
            try {
                await api("/api/plan", { method: "POST", body: { amount: sh.querySelector("#pl-v").value || 0 } });
                notify("success"); toast("План сохранён"); closeSheet(); render(true);
            } catch (err) { toast(err.message, "err"); e.currentTarget.disabled = false; }
        });
    }
    // ---------- обновление Cardinal Plus (из релизов на GitHub) ----------
    const updBanner = (u) => u && u.available ? `<button class="banner upd-banner" id="upd-banner"><div class="ring">${icon("refresh")}</div>
        <div class="grow"><div class="t">Вышла Cardinal Plus ${esc(u.version)}</div><div class="s">Нажмите, чтобы обновить — настройки и плагины сохранятся</div></div>
        <div class="chev">${icon("chevron")}</div></button>` : "";
    const updWait = (text) => `<div class="empty" style="padding:24px 12px 12px"><div class="e spin">${icon("refresh")}</div><div class="h">${esc(text)}</div>Не закрывайте Cardinal на компьютере.</div>`;
    async function updateSheet() {
        haptic();
        const sh = openSheet(`<div class="head"><div class="ic tint-brand">${icon("refresh")}</div><div style="flex:1;min-width:0"><div class="title">Обновление Cardinal Plus</div>
            <div class="sub" id="up-sub">Проверяю, есть ли новая версия…</div></div></div><div id="up-body">${updWait("Спрашиваю GitHub…").replace("Не закрывайте Cardinal на компьютере.", "")}</div>`);
        let st;
        try { st = await api("/api/plus/update?check=1"); }
        catch (e) { const b = sh.querySelector("#up-body"); if (b) b.innerHTML = errorBox(e); return; }
        drawUpdate(sh, st);
    }
    function drawUpdate(sh, st) {
        const body = sh.querySelector("#up-body"), sub = sh.querySelector("#up-sub");
        if (!body || !sh.isConnected) return;
        sub.textContent = `У вас версия ${st.version}`;
        if (!st.configured) {
            body.innerHTML = `<div class="plugin-desc">В этой сборке проверка обновлений не настроена. Новую версию Cardinal Plus скачайте там же, где взяли эту.</div>`;
            return;
        }
        if (st.busy) return followUpdate(sh, st);
        if (st.available) {
            const L = st.latest, when = L.published ? new Date(L.published).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
            body.innerHTML = `<div class="up-card"><div class="up-v">Вышла версия ${esc(L.version)}</div>${when ? `<div class="up-d">${esc(when)}</div>` : ""}
                    ${L.notes ? `<div class="up-notes">${esc(L.notes)}</div>` : ""}</div>
                <button class="btn" id="up-go">${icon("refresh")}<span>Обновить до ${esc(L.version)}</span></button>
                <div class="note">Cardinal сам скачает новую версию, сохранит копию текущей и перезапустится — это займёт около минуты. Настройки, ключи и плагины не тронутся.</div>`;
            body.querySelector("#up-go").addEventListener("click", async () => {
                if (!(await confirmDialog(`Обновить Cardinal Plus до ${L.version}? Cardinal перезапустится, приложение нужно будет открыть заново.`))) return;
                haptic("medium");
                let r;
                try { r = await api("/api/plus/update", { method: "POST", body: {} }); }
                catch (e) { toast(e.message, "err"); notify("error"); return; }
                followUpdate(sh, r);
            });
            return;
        }
        body.innerHTML = st.error
            ? `<div class="warn-box">${icon("alert")}<div>${esc(st.error)}</div></div>`
            : `<div class="empty" style="padding:18px 12px 8px"><div class="e">${icon("check")}</div><div class="h">У вас последняя версия</div>Cardinal Plus ${esc(st.version)}</div>`;
    }
    async function followUpdate(sh, st) {
        const body = sh.querySelector("#up-body");
        const to = st.latest ? st.latest.version : "";
        body.innerHTML = updWait(st.stage_text || "Скачиваю обновление…");
        for (let i = 0; i < 400; i++) {           // до ~9 минут: вдруг ставятся новые библиотеки
            await new Promise((r) => setTimeout(r, 1400));
            if (!sh.isConnected) return;           // окно закрыли — обновление идёт дальше само
            try { st = await api("/api/plus/update"); } catch (e) { break; }   // сервер ушёл на перезапуск
            if (st.stage === "restart" || st.result) break;
            if (!st.busy) {
                body.innerHTML = `<div class="warn-box">${icon("alert")}<div>${esc(st.error || "Обновление не удалось.")}<br>Ничего не сломалось — работает прежняя версия.</div></div>`;
                notify("error");
                return;
            }
            body.innerHTML = updWait(st.stage_text || "Обновляю…");
        }
        notify("success");
        if (state.keepAlive) { toast(`Cardinal Plus ${(st.result && st.result.to) || to} установлен`); return waitRestart(body, "Cardinal перезапускается с новой версией"); }
        body.innerHTML = `<div class="empty" style="padding:24px 12px 12px"><div class="e">${icon("check")}</div><div class="h">Cardinal Plus ${esc((st.result && st.result.to) || to)} установлен</div>${inTelegram
                ? "Cardinal перезапускается. Через полминуты откройте приложение заново кнопкой в боте."
                : "Cardinal перезапускается. Через полминуты отправьте боту <code>/web</code> и войдите по новой ссылке."}</div>
            ${inTelegram ? `<button class="btn" id="up-close">Закрыть приложение</button>` : ""}`;
        const c = body.querySelector("#up-close");
        if (c) c.addEventListener("click", () => { try { tg.close(); } catch (e) {} });
    }
    const healthBanner = (list) => (list || []).map((h) => `<div class="banner health-banner"><div class="ring">${icon("alert")}</div>
        <div class="grow"><div class="t">${esc(h.title)}</div><div class="s">${esc(h.text)}</div></div>
        <button class="btn-sm" data-health="${esc(h.id)}">${esc(h.button)}</button></div>`).join("");
    function bindHealth() {
        $view.querySelectorAll("[data-health]").forEach((b) => b.addEventListener("click", async () => {
            haptic();
            if (b.dataset.health === "notify_off") return openNotifications();
            b.disabled = true;
            try { await api("/api/health/fix", { method: "POST", body: { id: b.dataset.health } }); notify("success"); toast("Готово"); render(true); }
            catch (e) { toast(e.message, "err"); notify("error"); b.disabled = false; }
        }));
    }
    const guardBanner = (g) => g && g.enabled && g.state === "down" ? `<div class="banner guard-banner"><div class="ring">${icon("alert")}</div>
        <div class="grow"><div class="t">Нет связи с FunPay${g.down_since ? ` с ${hm(new Date(g.down_since * 1000))}` : ""}</div><div class="s">${esc(g.reason || "")}</div></div></div>` : "";

    // ---------- Отзывы ----------
    let reviewsFilter = "", reviewsQuery = "";
    const RV_PS = [20, 50, 100];
    let reviewsPage = 1, reviewsPs = lsPageSize("cp_ps_reviews", RV_PS, 20);
    async function renderReviews(screen, alive) {
        const desk = isDesktop();
        const right = `<div style="display:flex;gap:8px"><button class="btn-sm" id="rv-fetch" title="Проверить последние завершённые заказы на FunPay">${icon("history")}${isDesktop() ? "<span>Загрузить старые</span>" : ""}</button>
            <button class="icon-btn" id="rv-reload" aria-label="Обновить">${icon("refresh")}</button></div>`;
        if (!screen.keep) paint(pageHead("Отзывы", "", right) + sk(110) + sk(150) + sk(150));
        let d;
        try { d = await api(`/api/reviews?filter=${encodeURIComponent(reviewsFilter)}&q=${encodeURIComponent(reviewsQuery)}`); }
        catch (e) { if (alive()) paint(backLink() + pageHead("Отзывы", "", right) + errorBox(e)); return; }
        if (!alive()) return;
        screen.keep = false;
        const job = d.job && d.job.running ? `<div class="note" id="rv-job">Проверяю заказы на FunPay: ${d.job.done} из ${d.job.total}, найдено отзывов: ${d.job.found}…</div>` : "";
        const sub = d.total ? `Средняя оценка ${num(d.avg, 2)} · ${d.total} ${plural(d.total, "отзыв", "отзыва", "отзывов")}` : "Отзывов пока нет";
        const chips = [["", "Все", d.total], ["bad", "Плохие", d.bad], ["noreply", "Без ответа", d.no_reply]]
            .concat(desk ? [5, 4, 3, 2, 1].map((n) => [String(n), `${n} ★`, d.stars[n]]) : []);
        const dist = [5, 4, 3, 2, 1].map((n) => { const c = d.stars[n] || 0, p = d.total ? Math.round(c / d.total * 100) : 0;
            return `<div class="rv-dist"><span>${n} ★</span><div class="track"><i class="${n <= 3 ? "bad" : ""}" style="width:${p}%"></i></div><b class="tnum">${c}</b></div>`; }).join("");
        const summary = desk ? `
            <div class="kpis">
                <div class="kpi"><div class="h"><div class="ic tint-amber">${icon("star")}</div>Средняя оценка</div><div class="v tnum">${d.avg ? num(d.avg, 2) : "—"}</div><div class="f">${d.avg ? starsHtml(Math.round(d.avg)) : "пока нет отзывов"}</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-blue">${icon("history")}</div>За 30 дней</div><div class="v tnum">${d.month.count}</div><div class="f">${d.month.avg ? `средняя ${num(d.month.avg, 2)}` : "новых не было"}</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-red">${icon("alert")}</div>Плохие (1–3 ★)</div><div class="v tnum ${d.bad ? "red-t" : ""}">${d.bad}</div><div class="f">${d.total ? `${Math.round(d.bad / d.total * 100)}% всех отзывов` : ""}</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-violet">${icon("chat")}</div>Без ответа</div><div class="v tnum">${d.no_reply}</div><div class="f">${d.no_reply ? `<button class="btn-sm" data-rf="noreply" style="padding:4px 9px;font-size:12.5px">Показать</button>` : "на все отзывы есть ответ"}</div></div>
            </div>
            ${d.total ? `<div class="panel" style="margin-bottom:14px"><div class="panel-h"><div class="ic tint-amber">${icon("chart")}</div><div><div class="t">Оценки</div><div class="s">сколько отзывов с каждой оценкой</div></div></div>${dist}</div>` : ""}`
            : (d.total ? `<div class="rv-sum"><div class="big tnum">${num(d.avg, 1)}</div><div>${starsHtml(Math.round(d.avg))}<div class="s">${d.total} ${plural(d.total, "отзыв", "отзыва", "отзывов")} · плохих ${d.bad} · без ответа ${d.no_reply}</div></div></div>` : "");
        const card = (r) => `
            <div class="rv-card ${r.stars <= 3 ? "bad" : ""}" data-oid="${esc(r.order_id)}">
                <div class="rv-h">${buyerAvatar(r.buyer)}<div class="body"><div class="t"><span class="txt">${esc(r.buyer || "Покупатель")}</span>${starsHtml(r.stars)}</div>
                    <div class="s">${tsDay(r.first_seen)} · #${esc(r.order_id)}${r.title ? ` · ${esc(r.title)}` : ""}</div></div></div>
                <div class="rv-text">${r.text ? esc(r.text) : `<span class="muted">Без текста</span>`}</div>
                ${r.reply ? `<div class="rv-reply"><div class="l">Ваш ответ</div>${esc(r.reply)}</div>` : ""}
                <div class="rv-acts">
                    <button class="btn-sm ${r.reply ? "" : "primary"}" data-rv-reply="${esc(r.order_id)}">${icon(r.reply ? "pencil" : "chat")}<span>${r.reply ? "Изменить ответ" : "Ответить"}</span></button>
                    ${r.reply ? `<button class="btn-sm" data-rv-del="${esc(r.order_id)}">${icon("trash")}<span class="hide-xs">Удалить ответ</span></button>` : ""}
                    <span class="grow"></span>
                    <button class="icon-btn" data-rv-chat="${esc(r.order_id)}" title="Чат с покупателем">${icon("chat")}</button>
                    <button class="icon-btn" data-link-o="${esc(r.order_id)}" title="Заказ на FunPay">${icon("external")}</button>
                </div>
            </div>`;
        paint(`${backLink()}${pageHead("Отзывы", esc(sub), right)}${job}${summary}
            <div class="${desk ? "toolbar" : ""}">
                <label class="search">${icon("search")}<input id="rv-q" type="search" placeholder="Ник, текст или номер заказа" value="${esc(reviewsQuery)}" autocomplete="off"></label>
                <div class="chips">${chips.map(([v, l, n]) => `<button class="chip ${v === reviewsFilter ? "active" : ""}" data-rf="${v}">${l}<span class="n">${n}</span></button>`).join("")}</div>
            </div>
            <div id="rv-list"></div>`);
        const byId = Object.fromEntries(d.items.map((r) => [r.order_id, r]));
        const drawItems = () => {
            const box = $("rv-list");
            if (!box) return;
            if (!d.items.length) {
                box.innerHTML = d.total ? emptyBox("search", "Ничего не нашлось", "Попробуйте другой фильтр")
                    : emptyBox("star", "Отзывов пока нет", "Новые отзывы появятся здесь сами. Старые можно загрузить кнопкой «Загрузить старые» — я проверю последние завершённые заказы.");
                return;
            }
            const pg = paginate(d.items, reviewsPage, reviewsPs); reviewsPage = pg.page;
            box.innerHTML = `<div class="${desk ? "rv-grid" : ""}">${pg.slice.map(card).join("")}</div>${pagerHtml("rv", pg, reviewsPs, RV_PS)}`;
            box.querySelectorAll("[data-rv-reply]").forEach((b) => b.addEventListener("click", () => reviewReplySheet(byId[b.dataset.rvReply], () => { screen.keep = true; renderReviews(screen, alive); })));
            box.querySelectorAll("[data-rv-del]").forEach((b) => b.addEventListener("click", async () => {
                if (!(await confirmDialog("Удалить ваш ответ на этот отзыв на FunPay?"))) return;
                try { await api("/api/reviews/reply", { method: "POST", body: { order_id: b.dataset.rvDel, delete: true } }); toast("Ответ удалён"); screen.keep = true; renderReviews(screen, alive); }
                catch (err) { toast(err.message, "err"); }
            }));
            box.querySelectorAll("[data-rv-chat]").forEach((b) => b.addEventListener("click", () => { const r = byId[b.dataset.rvChat]; openChatByName(r.buyer, r.chat_id); }));
            box.querySelectorAll("[data-link-o]").forEach((b) => b.addEventListener("click", () => openLink(`https://funpay.com/orders/${b.dataset.linkO}/`)));
            bindPager(box, "rv", (p) => { reviewsPage = p; drawItems(); }, (s) => { reviewsPs = s; reviewsPage = 1; lsSet("cp_ps_reviews", String(s)); drawItems(); }, box);
        };
        drawItems();
        $view.querySelectorAll("[data-rf]").forEach((b) => b.addEventListener("click", () => { haptic("light"); reviewsFilter = b.dataset.rf; reviewsPage = 1; screen.keep = true; renderReviews(screen, alive); }));
        let qt;
        $("rv-q").addEventListener("input", (e) => { clearTimeout(qt); qt = setTimeout(() => { reviewsQuery = e.target.value; reviewsPage = 1; screen.keep = true; renderReviews(screen, alive).then(() => { const i = $("rv-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 350); });
        $("rv-reload").addEventListener("click", () => { haptic(); render(); });
        $("rv-fetch").addEventListener("click", async (e) => {
            e.currentTarget.disabled = true;
            try {
                const r = await api("/api/reviews/fetch", { method: "POST", body: { limit: 40 } });
                toast(r.job.total ? `Проверяю заказы: ${r.job.total}` : "Все последние заказы уже проверены");
                if (r.job.total) pollReviewsJob(alive, screen);
            } catch (err) { toast(err.message, "err"); }
            finally { const b = $("rv-fetch"); if (b) b.disabled = false; }
        });
        if (d.job && d.job.running) pollReviewsJob(alive, screen);
    }
    function pollReviewsJob(alive, screen) {
        const t = setInterval(async () => {
            if (!alive()) return clearInterval(t);
            try {
                const d = await api("/api/reviews?filter=x");
                const el = $("rv-job");
                if (d.job && d.job.running) { if (el) el.textContent = `Проверяю заказы на FunPay: ${d.job.done} из ${d.job.total}, найдено отзывов: ${d.job.found}…`; return; }
                clearInterval(t);
                if (d.job) toast(`Готово: найдено отзывов — ${d.job.found}`);
                screen.keep = true; renderReviews(screen, alive);
            } catch (e) { clearInterval(t); }
        }, 2000);
        chatTimers.push(t);
    }
    function reviewReplySheet(r, onDone) {
        haptic();
        const sh = openSheet(`<div class="detail">
            <div class="head"><div style="flex:1;min-width:0"><div class="title">${r.reply ? "Изменить ответ" : "Ответ на отзыв"} ${starsHtml(r.stars)}</div><div class="sub">${esc(r.buyer)} · заказ #${esc(r.order_id)}</div></div></div>
            <div class="rv-quote">${r.text ? esc(r.text) : "Без текста"}</div>
            <div class="list"><div class="field"><label for="rr-t">Ваш ответ — его увидят все на FunPay</label>
                <textarea id="rr-t" rows="5" maxlength="999" placeholder="Например: Спасибо за отзыв! Разберёмся и всё исправим.">${esc(r.reply || "")}</textarea>
                <div class="hint"><span id="rr-n">${(r.reply || "").length}</span> / 999</div></div></div>
            <div style="margin-top:14px"><button class="btn" id="rr-save">${icon("send")}Опубликовать</button></div></div>`);
        const ta = sh.querySelector("#rr-t");
        ta.addEventListener("input", () => { sh.querySelector("#rr-n").textContent = ta.value.length; });
        setTimeout(() => ta.focus(), 250);
        sh.querySelector("#rr-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            if (!ta.value.trim()) { toast("Напишите ответ", "err"); return; }
            btn.disabled = true;
            try { await api("/api/reviews/reply", { method: "POST", body: { order_id: r.order_id, text: ta.value } }); notify("success"); toast("Ответ опубликован"); closeSheet(); onDone(); }
            catch (err) { toast(err.message, "err"); notify("error"); btn.disabled = false; }
        });
    }

    // ---------- Покупатели (Панель) ----------
    const BY_PS = [25, 50, 100];
    let buyersData = null, buyersQ = "", buyersSort = "spent", buyersFlt = "";
    let buyersPage = 1, buyersPs = lsPageSize("cp_ps_buyers", BY_PS, 25);
    async function renderBuyers(screen, alive, refresh) {
        const head = (sub) => pageHead("Покупатели", sub, `<button class="icon-btn" id="by-reload" title="Загрузить заново с FunPay">${icon("refresh")}</button>`);
        if (!buyersData || refresh === true) {
            paint(head(`<span id="by-progress">Загружаю заказы за год с FunPay…</span>`) + `<div class="kpis">${sk(108, 0).repeat(4)}</div>` + sk(420));
            $("by-reload").addEventListener("click", () => { buyersData = null; render(true); });
            try { buyersData = await loadReady(`/api/buyers${refresh === true ? "?refresh=1" : ""}`, alive, (p) => { const el = $("by-progress"); if (el) el.textContent = `Загружаю заказы за год с FunPay… страниц: ${p}`; }); }
            catch (e) { if (alive()) paint(head("") + errorBox(e)); return; }
            if (!buyersData) return;
        }
        const all = buyersData.buyers;
        const repeat = all.filter((b) => b.repeat).length;
        const rubTotal = all.reduce((s, b) => s + (b.spent["₽"] || 0), 0);
        const blCount = all.filter((b) => b.blacklisted).length;
        const flt = { repeat: (b) => b.repeat, bad: (b) => b.reviews && b.reviews.bad, refunds: (b) => b.refunds > 0, bl: (b) => b.blacklisted };
        const sorters = { spent: (a, b) => (b.spent["₽"] || 0) - (a.spent["₽"] || 0), orders: (a, b) => b.orders - a.orders, last: (a, b) => String(b.last || "").localeCompare(String(a.last || "")) };
        const draw = () => {
            const q = buyersQ.trim().toLowerCase();
            const list = all.filter((b) => (!buyersFlt || flt[buyersFlt](b)) && (!q || b.name.toLowerCase().includes(q) || String(b.favorite || "").toLowerCase().includes(q))).sort(sorters[buyersSort]);
            const pg = paginate(list, buyersPage, buyersPs); buyersPage = pg.page;
            const spent = (b) => Object.entries(b.spent).map(([c, v]) => money(v, c)).join(" · ") || "—";
            const tbl = $("by-table");
            tbl.innerHTML = list.length ? `<div class="table-wrap"><table class="table by-table"><thead><tr><th>Покупатель</th><th class="num">Заказов</th><th class="num">Потратил</th><th class="num">Возвраты</th><th>Отзывы</th><th class="num">Первый</th><th class="num">Последний</th><th>Чаще покупает</th></tr></thead><tbody>
                ${pg.slice.map((b) => `<tr data-bi="${all.indexOf(b)}"><td><div class="who">${buyerAvatar(b.name)}<span class="desc">${esc(b.name)}</span>${trustPillHtml(computeBuyerTrust(b))}</div></td>
                    <td class="num tnum">${b.orders}</td><td class="num tnum">${spent(b)}</td><td class="num ${b.refunds ? "red-t" : "muted"}">${b.refunds || "—"}</td>
                    <td>${b.reviews ? `${starsHtml(Math.round(b.reviews.avg), "sm")} <span class="muted">${b.reviews.count}</span>` : `<span class="muted">—</span>`}</td>
                    <td class="num muted">${b.first ? new Date(b.first).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "2-digit" }) : ""}</td>
                    <td class="num">${b.last ? shortTime(b.last) : ""}</td><td><div class="desc fav" title="${esc(b.favorite || "")}">${esc(b.favorite || "")}</div></td></tr>`).join("")}
                </tbody></table></div>${pagerHtml("by", pg, buyersPs, BY_PS)}`
                : emptyBox("search", "Никого не нашлось", "Попробуйте другой запрос или фильтр");
            $("by-count").textContent = list.length !== all.length ? `найдено ${list.length}` : "";
            tbl.querySelectorAll("tr[data-bi]").forEach((tr) => tr.addEventListener("click", () => buyerSheet(all[+tr.dataset.bi], draw)));
            bindPager(tbl, "by", (p) => { buyersPage = p; draw(); }, (s) => { buyersPs = s; buyersPage = 1; lsSet("cp_ps_buyers", String(s)); draw(); }, tbl);
        };
        const sortChips = [["spent", "По сумме"], ["orders", "По заказам"], ["last", "Недавние"]];
        const fltChips = [["", "Все", all.length], ["repeat", "Постоянные", repeat], ["bad", "С плохими отзывами", all.filter(flt.bad).length], ["refunds", "С возвратами", all.filter(flt.refunds).length], ["bl", "В ЧС", blCount]];
        paint(`${head(`${all.length} ${plural(all.length, "покупатель", "покупателя", "покупателей")} за год${buyersData.partial ? ` · с ${new Date(buyersData.covered_from).toLocaleDateString("ru-RU")}` : ""}`)}
            <div class="kpis">
                <div class="kpi"><div class="h"><div class="ic tint-blue">${icon("users")}</div>Покупателей</div><div class="v tnum">${num(all.length, 0)}</div><div class="f">за последний год</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-green">${icon("restore")}</div>Вернулись снова</div><div class="v tnum">${repeat}</div><div class="f">${all.length ? Math.round(repeat / all.length * 100) : 0}% покупают повторно</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-brand">${icon("coins")}</div>В среднем на покупателя</div><div class="v tnum">${money(all.length ? Math.round(rubTotal / all.length) : 0)}</div><div class="f">всего ${money(Math.round(rubTotal))}</div></div>
                <div class="kpi"><div class="h"><div class="ic tint-red">${icon("ban")}</div>В чёрном списке</div><div class="v tnum">${blCount}</div><div class="f"><button class="btn-sm" id="by-bl" style="padding:4px 9px;font-size:12.5px">Чёрный список</button></div></div>
            </div>
            <div class="toolbar">
                <label class="search">${icon("search")}<input id="by-q" type="search" placeholder="Ник или товар" value="${esc(buyersQ)}" autocomplete="off"></label>
                <div class="chips">${fltChips.map(([v, l, n]) => `<button class="chip ${v === buyersFlt ? "active" : ""}" data-bf="${v}">${l}<span class="n">${n}</span></button>`).join("")}</div>
            </div>
            <div class="by-sort"><span class="muted">Сортировка:</span>${sortChips.map(([v, l]) => `<button class="link-btn ${v === buyersSort ? "on" : ""}" data-bs="${v}">${l}</button>`).join("")}<span class="grow"></span><span class="muted" id="by-count"></span></div>
            <div class="panel" id="by-table"></div>`);
        draw();
        $("by-reload").addEventListener("click", () => { buyersData = null; render(true); });
        $("by-bl").addEventListener("click", () => push({ type: "blacklist" }));
        $("by-q").addEventListener("input", (e) => { buyersQ = e.target.value; buyersPage = 1; draw(); });
        $view.querySelectorAll("[data-bf]").forEach((b) => b.addEventListener("click", () => { buyersFlt = b.dataset.bf; buyersPage = 1; $view.querySelectorAll("[data-bf]").forEach((x) => x.classList.toggle("active", x === b)); draw(); }));
        $view.querySelectorAll("[data-bs]").forEach((b) => b.addEventListener("click", () => { buyersSort = b.dataset.bs; buyersPage = 1; $view.querySelectorAll("[data-bs]").forEach((x) => x.classList.toggle("on", x === b)); draw(); }));
    }
    function buyerSheet(b, redraw) {
        haptic();
        const spent = Object.entries(b.spent).map(([c, v]) => money(v, c)).join(" · ") || "—";
        const sh = openSheet(`<div class="detail">
            <div class="head">${buyerAvatar(b.name)}<div style="flex:1;min-width:0"><div class="title">${esc(b.name)}</div><div class="sub">${b.blacklisted ? "В чёрном списке" : b.repeat ? "Постоянный покупатель" : "Покупатель"}</div></div></div>
            ${trustCardHtml(computeBuyerTrust(b))}
            <div class="list">
                <div class="kv-row"><span class="k">Заказов</span><span class="v tnum">${b.orders}${b.refunds ? ` · возвратов ${b.refunds}` : ""}</span></div>
                <div class="kv-row"><span class="k">Потратил</span><span class="v tnum">${spent}</span></div>
                <div class="kv-row"><span class="k">Первая покупка</span><span class="v">${b.first ? fullDate(b.first) : "—"}</span></div>
                <div class="kv-row"><span class="k">Последняя</span><span class="v">${b.last ? fullDate(b.last) : "—"}</span></div>
                ${b.favorite ? `<div class="kv-row"><span class="k">Чаще покупает</span><span class="v">${esc(b.favorite)}</span></div>` : ""}
                <div class="kv-row"><span class="k">Отзывы</span><span class="v">${b.reviews ? `${starsHtml(Math.round(b.reviews.avg), "sm")} ${num(b.reviews.avg, 1)} · ${b.reviews.count}${b.reviews.bad ? ` · плохих ${b.reviews.bad}` : ""}` : "нет"}</span></div>
            </div>
            <div style="margin-top:14px;display:grid;gap:8px">
                <button class="btn" id="bs-chat">${icon("chat")}Открыть чат</button>
                ${b.id ? `<button class="btn secondary" id="bs-prof">${icon("external")}Профиль на FunPay</button>` : ""}
                <button class="btn ${b.blacklisted ? "secondary" : "danger"}" id="bs-bl">${icon(b.blacklisted ? "check" : "userx")}${b.blacklisted ? "Убрать из чёрного списка" : "В чёрный список"}</button>
            </div></div>`);
        sh.querySelector("#bs-chat").addEventListener("click", () => { closeSheet(true); openChatByName(b.name); });
        const pr = sh.querySelector("#bs-prof"); if (pr) pr.addEventListener("click", () => openLink(`https://funpay.com/users/${b.id}/`));
        sh.querySelector("#bs-bl").addEventListener("click", async () => {
            if (!b.blacklisted && !(await confirmDialog(`Добавить ${b.name} в чёрный список?`))) return;
            try { await blacklistChange(b.blacklisted ? "remove" : "add", b.name); b.blacklisted = !b.blacklisted; closeSheet(); redraw(); }
            catch (e) { toast(e.message, "err"); }
        });
    }

    // ---------- себестоимость (Статистика) ----------
    function costsSheet(d, onSaved) {
        haptic();
        const costs = { ...(d.costs.costs || {}) };
        const titles = [...new Set([...(d.titles || []), ...Object.keys(costs)])];
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-green" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("coins")}</div>
                <div style="flex:1;min-width:0"><div class="title">Себестоимость</div><div class="sub">Сколько вам стоит 1 штука — из этого считается чистая прибыль</div></div></div>
            <div class="list" style="margin-bottom:10px"><div class="field"><label for="cs-pct">Для товаров без своей цены: % от цены продажи</label>
                <input type="number" inputmode="decimal" id="cs-pct" min="0" max="100" step="1" value="${d.costs.default_pct || ""}" placeholder="0 — не считать">
                <div class="hint">Например, 60 — если закупаете примерно за 60% от цены. 0 — такие товары в прибыль не попадают.</div></div></div>
            <label class="search">${icon("search")}<input id="cs-q" type="search" placeholder="Найти товар" autocomplete="off"></label>
            <div class="list cs-list" id="cs-list"></div>
            <div style="margin-top:14px"><button class="btn" id="cs-save">${icon("check")}Сохранить</button></div></div>`);
        const draw = () => {
            const q = sh.querySelector("#cs-q").value.trim().toLowerCase();
            sh.querySelector("#cs-list").innerHTML = titles.filter((t) => !q || t.toLowerCase().includes(q)).slice(0, 150).map((t) => `
                <div class="item no-icon cs-row"><div class="body"><div class="t"><span class="txt" title="${esc(t)}">${esc(t)}</span></div></div>
                    <input type="number" inputmode="decimal" min="0" step="any" data-ct="${esc(t)}" value="${costs[t] ?? ""}" placeholder="₽ за шт."></div>`).join("") || `<div class="empty-sm">Нет товаров</div>`;
            sh.querySelectorAll("[data-ct]").forEach((inp) => inp.addEventListener("input", () => { costs[inp.dataset.ct] = inp.value; }));
        };
        draw();
        sh.querySelector("#cs-q").addEventListener("input", draw);
        sh.querySelector("#cs-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
                const pct = sh.querySelector("#cs-pct").value || 0;
                if (Number(pct) !== Number(d.costs.default_pct || 0)) await api("/api/costs", { method: "POST", body: { default_pct: pct } });
                for (const t of titles) {
                    const was = (d.costs.costs || {})[t], now = costs[t];
                    if (String(was ?? "") !== String(now ?? "")) await api("/api/costs", { method: "POST", body: { title: t, cost: now === "" ? null : now } });
                }
                notify("success"); toast("Себестоимость сохранена"); closeSheet(); onSaved();
            } catch (err) { toast(err.message, "err"); btn.disabled = false; }
        });
    }

    // ---------- Расписание лотов ----------
    const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
    function daysLabel(days) {
        const s = [...days].sort().join(",");
        if (s === "0,1,2,3,4,5,6") return "каждый день";
        if (s === "0,1,2,3,4") return "по будням";
        if (s === "5,6") return "по выходным";
        return days.map((d) => DAYS[d]).join(", ");
    }
    async function renderSchedule(screen, alive) {
        const head = () => backLink() + pageHead(isDesktop() ? "Расписание лотов" : "Расписание", "Лоты сами включаются и выключаются по времени", `<button class="btn-sm primary" id="sc-new">${icon("plus")}<span>Новое</span></button>`);
        paint(head() + sk(96) + sk(96));
        let d;
        try { d = await api("/api/lots/schedule"); } catch (e) { if (alive()) paint(head() + errorBox(e)); return; }
        if (!alive()) return;
        const rules = d.rules;
        paint(`${head()}
            ${rules.length ? `<div class="sc-list">${rules.map((r) => `
                <div class="sc-card ${r.enabled ? "" : "off"}" data-rule="${esc(r.id)}" role="button">
                    <div class="sc-time"><b class="tnum">${esc(r.on)}</b><span>—</span><b class="tnum">${esc(r.off)}</b></div>
                    <div class="body"><div class="t">${esc(r.name)}</div>
                        <div class="s">${daysLabel(r.days)} · ${r.lots.length} ${plural(r.lots.length, "лот", "лота", "лотов")}${r.enabled ? ` · <span class="badge ${r.now_on ? "closed" : "paid"} plain">сейчас ${r.now_on ? "включены" : "выключены"}</span>` : ""}</div></div>
                    <span data-stop>${sw(`data-sc-toggle="${esc(r.id)}"`, r.enabled)}</span>
                </div>`).join("")}</div>`
                : emptyBox("clock", "Расписаний пока нет", "Например: лоты работают с 08:00 до 23:00, а ночью выключены — чтобы не получать заказы, когда вы спите.")}
            ${d.log.length ? `${sectionHead("Последние изменения")}<div class="list">${d.log.map((l) => `<div class="item"><div class="ic tint-${l.action === "on" ? "green" : "gray"}">${icon(l.action === "on" ? "check" : "pause")}</div>
                <div class="body"><div class="t">${esc(l.rule)}: ${l.action === "on" ? "включено" : "выключено"} ${l.ok} ${plural(l.ok, "лот", "лота", "лотов")}</div><div class="s">${tsFull(l.t)}${l.failed ? ` · не получилось: ${l.failed}` : ""}</div></div></div>`).join("")}</div>` : ""}
            <div class="note">Лоты меняются только в момент начала и конца окна. Если вы вручную включите лот ночью, расписание не будет выключать его снова до следующего вечера.</div>`);
        $("sc-new").addEventListener("click", () => scheduleEditor(null, () => render()));
        $view.querySelectorAll("[data-rule]").forEach((el) => el.addEventListener("click", (e) => {
            if (e.target.closest("[data-stop]")) return;
            scheduleEditor(rules.find((r) => r.id === el.dataset.rule), () => render());
        }));
        $view.querySelectorAll("[data-sc-toggle]").forEach((inp) => inp.addEventListener("change", async () => {
            inp.disabled = true;
            try { await api("/api/lots/schedule", { method: "POST", body: { action: "toggle", id: inp.dataset.scToggle, enabled: inp.checked } }); toast(inp.checked ? "Расписание включено" : "Расписание выключено"); render(); }
            catch (e) { inp.checked = !inp.checked; toast(e.message, "err"); inp.disabled = false; }
        }));
    }
    async function scheduleEditor(rule, onSaved) {
        haptic();
        const r = rule ? { ...rule, days: [...rule.days], lots: [...rule.lots] } : { name: "", on: "08:00", off: "23:00", days: [0, 1, 2, 3, 4, 5, 6], lots: [] };
        const sh = openSheet(`<div class="detail" id="sce">${sk(50)}${sk(200)}</div>`);
        let games;
        try { games = (lotsData || await api("/api/lots")).games; lotsData = lotsData || { games }; }
        catch (e) { sh.querySelector("#sce").innerHTML = errorBox(e); return; }
        const flat = allLots(games);
        const picked = new Set(r.lots);
        const box = sh.querySelector("#sce");
        box.innerHTML = `
            <div class="head"><div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("clock")}</div>
                <div style="flex:1;min-width:0"><div class="title">${rule ? "Расписание" : "Новое расписание"}</div><div class="sub">В окне лоты включены, вне окна — выключены</div></div></div>
            <div class="list">
                <div class="field"><label for="sce-n">Название</label><input type="text" id="sce-n" maxlength="60" value="${esc(r.name)}" placeholder="Например: Ночью выключать"></div>
                <div class="field"><label>Лоты работают</label><div class="sce-times"><span>с</span><input type="time" id="sce-on" value="${esc(r.on)}" class="time-in"><span>до</span><input type="time" id="sce-off" value="${esc(r.off)}" class="time-in"></div>
                    <div class="hint">Можно через полночь: с 20:00 до 02:00.</div></div>
                <div class="field"><label>Дни</label><div class="sce-days">${DAYS.map((n, i) => `<button type="button" class="${r.days.includes(i) ? "on" : ""}" data-day="${i}">${n}</button>`).join("")}</div></div>
            </div>
            ${sectionHead("Какие лоты", `<span class="muted" id="sce-cnt"></span>`)}
            <label class="search">${icon("search")}<input id="sce-q" type="search" placeholder="Найти лот" autocomplete="off"></label>
            <div class="list sce-lots" id="sce-lots"></div>
            <div style="margin-top:14px;display:grid;gap:8px"><button class="btn" id="sce-save">${icon("check")}Сохранить</button>
                ${rule ? `<button class="btn danger" id="sce-del">${icon("trash")}Удалить расписание</button>` : ""}</div>`;
        const drawLots = () => {
            const q = box.querySelector("#sce-q").value.trim().toLowerCase();
            const items = flat.filter((l) => !q || `${l.title} ${l.game} ${l.sub}`.toLowerCase().includes(q)).sort((a, b) => picked.has(b.id) - picked.has(a.id));
            box.querySelector("#sce-lots").innerHTML = items.slice(0, 200).map((l) => `<label class="item no-icon sce-lot"><input type="checkbox" data-pick="${l.id}" ${picked.has(l.id) ? "checked" : ""}>
                <div class="body"><div class="t"><span class="txt">${esc(l.title)}</span></div><div class="s">${esc(l.game)} · ${esc(l.sub)}${l.active ? "" : " · выключен"}</div></div></label>`).join("") || `<div class="empty-sm">Лотов не найдено</div>`;
            box.querySelector("#sce-cnt").textContent = picked.size ? `выбрано ${picked.size}` : "";
            box.querySelectorAll("[data-pick]").forEach((c) => c.addEventListener("change", () => { picked[c.checked ? "add" : "delete"](+c.dataset.pick); box.querySelector("#sce-cnt").textContent = picked.size ? `выбрано ${picked.size}` : ""; }));
        };
        drawLots();
        box.querySelector("#sce-q").addEventListener("input", drawLots);
        box.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => { haptic("light"); b.classList.toggle("on"); }));
        box.querySelector("#sce-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            const days = [...box.querySelectorAll("[data-day].on")].map((b) => +b.dataset.day);
            const titles = Object.fromEntries(flat.filter((l) => picked.has(l.id)).map((l) => [l.id, l.title]));
            btn.disabled = true;
            try {
                await api("/api/lots/schedule", { method: "POST", body: { action: "save", rule: { id: rule && rule.id, name: box.querySelector("#sce-n").value,
                    on: box.querySelector("#sce-on").value, off: box.querySelector("#sce-off").value, days, lots: [...picked], titles, enabled: rule ? rule.enabled : true } } });
                notify("success"); toast("Расписание сохранено — лоты переключатся в ближайшую минуту"); closeSheet(); onSaved();
            } catch (err) { toast(err.message, "err"); btn.disabled = false; }
        });
        const del = box.querySelector("#sce-del");
        if (del) del.addEventListener("click", async () => {
            if (!(await confirmDialog(`Удалить расписание «${rule.name}»? Лоты останутся как есть.`))) return;
            try { await api("/api/lots/schedule", { method: "POST", body: { action: "delete", id: rule.id } }); toast("Расписание удалено"); closeSheet(); onSaved(); }
            catch (err) { toast(err.message, "err"); }
        });
    }

    // ---------- копия лота ----------
    async function copyLotSheet(lot, onDone) {
        haptic();
        const sh = openSheet(`<div class="detail" id="cl">${sk(50)}${sk(140)}</div>`);
        let d;
        try { d = await api(`/api/lots/${lot.id}/copy`); } catch (e) { sh.querySelector("#cl").innerHTML = errorBox(e); return; }
        const box = sh.querySelector("#cl");
        const cur = d.currency || lot.currency || "₽";
        const initBuyer = d.buyer_price ?? lot.price ?? "";
        box.innerHTML = `
            <div class="head"><div class="ic tint-violet" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("layers")}</div>
                <div style="flex:1;min-width:0"><div class="title">Копия лота</div><div class="sub">Новый лот с теми же описанием, картинками и настройками</div></div></div>
            <div class="list">
                ${d.has_title ? `<div class="field"><label for="cl-t">Название копии</label><input type="text" id="cl-t" maxlength="250" value="${esc(d.title)}"></div>` : ""}
                <div class="field">
                    <div class="price-pair">
                        <div class="price-pair-col">
                            <label for="cl-p">Для вас (получите), ${esc(cur)}</label>
                            <input type="number" inputmode="decimal" step="any" min="0" id="cl-p" value="${esc(d.price ?? "")}">
                        </div>
                        <div class="price-pair-col">
                            <label for="cl-buyer">Для покупателя, ${esc(cur)}</label>
                            <input type="number" inputmode="decimal" step="any" min="0" id="cl-buyer" value="${esc(initBuyer)}">
                        </div>
                    </div>
                    <div class="price-calc-meta" id="cl-calc-meta"></div>
                </div>
                <div class="item no-icon"><div class="body"><div class="t">Сразу включить</div><div class="s">Иначе копия будет выключенной — проверите и включите сами</div></div>${sw('id="cl-a"', false)}</div>
            </div>
            ${d.auto_delivery || d.secrets ? `<div class="note">Товары встроенной автовыдачи FunPay в копию не переносятся — иначе один товар продавался бы дважды. Добавьте их в копию на FunPay.</div>` : ""}
            <div style="margin-top:14px"><button class="btn" id="cl-go">${icon("layers")}Создать копию</button></div>`;
        const pair = bindPricePair({
            sellerIn: box.querySelector("#cl-p"),
            buyerIn: box.querySelector("#cl-buyer"),
            statusEl: box.querySelector("#cl-calc-meta"),
            subId: d.subcategory_id || lot.subId || null,
            lotId: lot.id,
            currency: cur,
            initialSeller: d.price,
            initialBuyer: initBuyer,
        });
        box.querySelector("#cl-go").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            const t = box.querySelector("#cl-t");
            btn.disabled = true;
            try {
                await pair.flush();
                await api(`/api/lots/${lot.id}/copy`, { method: "POST", body: { title: t ? t.value : null, price: box.querySelector("#cl-p").value, active: box.querySelector("#cl-a").checked } });
                notify("success"); toast("Копия создана — она появится в списке лотов"); closeSheet(); onDone();
            } catch (err) { toast(err.message, "err"); notify("error"); btn.disabled = false; }
        });
    }

    // ---------- уведомления в Telegram ----------
    async function openNotifications() {
        haptic();
        const sh = openSheet(`<div class="detail" id="nt">${sk(50)}${sk(300)}</div>`);
        let d;
        try { d = await api("/api/notifications"); } catch (e) { sh.querySelector("#nt").innerHTML = errorBox(e); return; }
        let chat = d.chats[0];
        const box = sh.querySelector("#nt");
        const draw = () => {
            box.innerHTML = `
                <div class="head"><div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("tg")}</div>
                    <div style="flex:1;min-width:0"><div class="title">Уведомления в Telegram</div><div class="sub">О чём Cardinal пишет в бота. Применяется сразу</div></div></div>
                ${d.chats.length > 1 ? `<div class="segmented" style="margin-bottom:12px">${d.chats.map((c) => `<button data-nc="${esc(c.id)}" class="${c.id === chat.id ? "active" : ""}">${esc(c.title)}</button>`).join("")}</div>` : ""}
                <div class="list">${d.types.map((t) => `<div class="item no-icon"><div class="body"><div class="t">${esc(t.label)}</div><div class="s">${esc(t.hint)}</div></div>${sw(`data-nt="${esc(t.code)}"`, chat.values[t.code])}</div>`).join("")}</div>
                <div class="note">Тихие часы, сторож и «покупатель ждёт ответа» — в Настройках → «Контроль и уведомления».</div>`;
            box.querySelectorAll("[data-nc]").forEach((b) => b.addEventListener("click", () => { chat = d.chats.find((c) => c.id === b.dataset.nc); draw(); }));
            box.querySelectorAll("[data-nt]").forEach((inp) => inp.addEventListener("change", async () => {
                inp.disabled = true;
                try { const r = await api("/api/notifications", { method: "POST", body: { chat: chat.id, type: inp.dataset.nt, value: inp.checked } }); inp.checked = r.value; chat.values[inp.dataset.nt] = r.value; haptic("light"); }
                catch (e) { inp.checked = !inp.checked; toast(e.message, "err"); }
                finally { inp.disabled = false; }
            }));
        };
        draw();
    }

    // ---------- резервная копия (Панель) ----------
    function backupSheet() {
        haptic();
        let file = null;
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-green" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("shield")}</div>
                <div style="flex:1;min-width:0"><div class="title">Резервная копия Cardinal+</div><div class="sub">Настройки, golden_key и токен бота, тексты, склад, плагины и их данные — одним файлом</div></div></div>
            ${sectionHead("Создать копию")}
            <div class="list"><div class="field"><label for="bk-p1">Пароль для файла</label><input type="password" id="bk-p1" autocomplete="new-password" placeholder="Не короче 8 символов">
                <input type="password" id="bk-p2" autocomplete="new-password" placeholder="Повторите пароль" style="margin-top:8px">
                <div class="hint">В копии ключ от вашего аккаунта FunPay — без пароля её не прочитать. Пароль не восстановить, запомните его.</div></div></div>
            <div class="bk-acts"><button class="btn" id="bk-dl">${icon("upload", "flip-v")}Скачать</button><button class="btn secondary" id="bk-tg">${icon("tg")}В Telegram</button></div>
            ${sectionHead("Восстановить из копии")}
            <div class="list"><div class="field"><button class="btn secondary" id="bk-pick">${icon("upload")}<span id="bk-fname">Выбрать файл .cpbak</span></button>
                <input type="file" id="bk-file" accept=".cpbak" hidden>
                <input type="password" id="bk-rp" autocomplete="current-password" placeholder="Пароль от копии" style="margin-top:8px">
                <div class="hint" id="bk-info">Текущие файлы перед восстановлением сохранятся в storage/backups. После восстановления Cardinal перезапустится.</div></div></div>
            <div class="bk-acts"><button class="btn secondary" id="bk-check" disabled>${icon("search")}Проверить</button><button class="btn danger" id="bk-restore" disabled>${icon("restore")}Восстановить</button></div></div>`);
        const pw = () => {
            const a = sh.querySelector("#bk-p1").value, b = sh.querySelector("#bk-p2").value;
            if (a.length < 8) { toast("Пароль — не короче 8 символов", "err"); return null; }
            if (a !== b) { toast("Пароли не совпадают", "err"); return null; }
            return a;
        };
        const make = async (send, btn) => {
            const password = pw();
            if (!password) return;
            btn.disabled = true;
            try {
                const r = await api("/api/backup/make", { method: "POST", body: { password, send } });
                if (send) toast(`Копия отправлена в Telegram: ${r.files} файлов`);
                else { downloadB64(r.name, r.content); toast(`Скачано: ${r.name}`); }
                notify("success");
            } catch (e) { toast(e.message, "err"); notify("error"); }
            finally { btn.disabled = false; }
        };
        sh.querySelector("#bk-dl").addEventListener("click", (e) => make(false, e.currentTarget));
        sh.querySelector("#bk-tg").addEventListener("click", (e) => make(true, e.currentTarget));
        const fileInp = sh.querySelector("#bk-file");
        sh.querySelector("#bk-pick").addEventListener("click", () => fileInp.click());
        fileInp.addEventListener("change", () => {
            file = fileInp.files[0] || null;
            sh.querySelector("#bk-fname").textContent = file ? file.name : "Выбрать файл .cpbak";
            sh.querySelector("#bk-check").disabled = sh.querySelector("#bk-restore").disabled = !file;
        });
        const body = async () => {
            if (!file) return null;
            if (file.size > 60 * 1024 * 1024) { toast("Файл слишком большой", "err"); return null; }
            return { content: bytesToB64(await file.arrayBuffer()), password: sh.querySelector("#bk-rp").value };
        };
        sh.querySelector("#bk-check").addEventListener("click", async (e) => {
            const btn = e.currentTarget, b = await body();
            if (!b) return;
            btn.disabled = true;
            try { const r = await api("/api/backup/inspect", { method: "POST", body: b }); sh.querySelector("#bk-info").textContent = `${r.note || "Копия"}: файлов ${r.files}, плагинов ${r.plugins}, файлов настроек ${r.configs}. Пароль подходит.`; notify("success"); }
            catch (err) { toast(err.message, "err"); }
            finally { btn.disabled = false; }
        });
        sh.querySelector("#bk-restore").addEventListener("click", async (e) => {
            const btn = e.currentTarget, b = await body();
            if (!b) return;
            if (!(await confirmDialog("Заменить текущие настройки, плагины и данные файлами из копии? Cardinal сразу перезапустится."))) return;
            btn.disabled = true;
            try {
                const r = await api("/api/backup/restore", { method: "POST", body: b });
                closeSheet();
                paint(emptyBox("restore", "Восстановлено, Cardinal перезапускается", `Файлов: ${r.files}. Прежние сохранены в ${esc(r.safety)}.<br>Приложение откроется заново примерно через полминуты.`));
                setTimeout(() => location.reload(), 30000);
            } catch (err) { toast(err.message, "err"); btn.disabled = false; }
        });
    }

    // ---------- журнал действий (Панель) ----------
    const AU_PS = [25, 50, 100];
    let auditKind = "", auditQ = "", auditPage = 1, auditPs = lsPageSize("cp_ps_audit", AU_PS, 25);
    async function renderAudit(screen, alive) {
        const head = () => backLink() + pageHead("Журнал действий", "Что и когда менялось в приложении. Тексты сообщений и пароли сюда не попадают");
        if (!screen.keep) paint(head() + sk(44) + sk(400));
        let d;
        try { d = await api(`/api/audit?kind=${encodeURIComponent(auditKind)}&q=${encodeURIComponent(auditQ)}`); }
        catch (e) { if (alive()) paint(head() + errorBox(e)); return; }
        if (!alive()) return;
        screen.keep = false;
        const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
        const chips = [["", "Всё", total], ...Object.entries(d.kinds).filter(([k]) => d.counts[k]).map(([k, l]) => [k, l, d.counts[k]])];
        const KIND_IC = { chats: ["chat", "blue"], lots: ["tag", "brand"], settings: ["sliders", "violet"], plugins: ["puzzle", "violet"], stock: ["inbox", "amber"], reviews: ["star", "amber"], money: ["coins", "green"], system: ["shield", "gray"], other: ["sparkle", "gray"] };
        paint(`${head()}
            <div class="toolbar"><label class="search">${icon("search")}<input id="au-q" type="search" placeholder="Поиск по журналу" value="${esc(auditQ)}" autocomplete="off"></label>
                <div class="chips">${chips.map(([v, l, n]) => `<button class="chip ${v === auditKind ? "active" : ""}" data-ak="${v}">${l}<span class="n">${n}</span></button>`).join("")}</div></div>
            <div id="au-list"></div>`);
        const drawItems = () => {
            const box = $("au-list");
            if (!box) return;
            if (!d.items.length) {
                box.innerHTML = emptyBox("history", total ? "Ничего не нашлось" : "Журнал пока пуст", total ? "Попробуйте другой фильтр" : "Здесь появятся изменения из приложения: лоты, настройки, ответы, плагины.");
                return;
            }
            const pg = paginate(d.items, auditPage, auditPs); auditPage = pg.page;
            box.innerHTML = `<div class="panel"><div class="table-wrap"><table class="table au-table"><thead><tr><th>Когда</th><th>Раздел</th><th>Что сделано</th><th>Кто</th></tr></thead><tbody>
                ${pg.slice.map((r) => { const [ic, tint] = KIND_IC[r.kind] || KIND_IC.other; return `<tr><td class="muted nowrap">${tsFull(r.t)}</td>
                    <td><span class="au-kind"><span class="ic tint-${tint}">${icon(ic)}</span>${esc(d.kinds[r.kind] || r.kind)}</span></td><td>${esc(r.text)}</td>
                    <td class="muted">${r.user ? `${esc(r.name || "")}${r.via ? ` · ${r.via === "browser" ? "браузер" : "Telegram"}` : ""}` : "Cardinal+"}</td></tr>`; }).join("")}
                </tbody></table></div></div>${pagerHtml("au", pg, auditPs, AU_PS)}`;
            bindPager(box, "au", (p) => { auditPage = p; drawItems(); }, (s) => { auditPs = s; auditPage = 1; lsSet("cp_ps_audit", String(s)); drawItems(); }, box);
        };
        drawItems();
        $view.querySelectorAll("[data-ak]").forEach((b) => b.addEventListener("click", () => { auditKind = b.dataset.ak; auditPage = 1; screen.keep = true; renderAudit(screen, alive); }));
        let qt;
        $("au-q").addEventListener("input", (e) => { clearTimeout(qt); qt = setTimeout(() => { auditQ = e.target.value; auditPage = 1; screen.keep = true; renderAudit(screen, alive).then(() => { const i = $("au-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 350); });
    }

    // ---------- Тепловая карта продаж (как на GitHub) ----------
    function salesHeatmapHtml(byDay, main) {
        if (!byDay || byDay.length < 7) return "";
        const map = new Map();
        const vals = [];
        for (const x of byDay) {
            const rev = (x.sum && x.sum[main]) || 0;
            map.set(x.date, { rev, count: x.count || 0 });
            if (rev > 0) vals.push(rev);
        }
        vals.sort((a, b) => a - b);
        const q = (p) => vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * p))] : 0;
        const t1 = q(0.25), t2 = q(0.55), t3 = q(0.82);
        const lvl = (v) => v <= 0 ? 0 : (v <= t1 ? 1 : (v <= t2 ? 2 : (v <= t3 ? 3 : 4)));

        // Серия дней подряд с продажами (streak)
        let curStreak = 0, bestStreak = 0, run = 0, activeDays = 0;
        for (const x of byDay) {
            const has = ((x.sum && x.sum[main]) || 0) > 0 || (x.count || 0) > 0;
            if (has) { activeDays++; run++; if (run > bestStreak) bestStreak = run; }
            else run = 0;
        }
        for (let i = byDay.length - 1; i >= 0; i--) {
            const x = byDay[i];
            const has = ((x.sum && x.sum[main]) || 0) > 0 || (x.count || 0) > 0;
            if (has) curStreak++; else break;
        }

        // Выравниваем старт по понедельнику, чтобы строки были Пн..Вс
        const firstDt = dayDate(byDay[0].date);
        const lastDt = dayDate(byDay[byDay.length - 1].date);
        const padBefore = (firstDt.getDay() + 6) % 7;
        const cells = [];
        for (let i = 0; i < padBefore; i++) cells.push(null);
        for (let d = new Date(firstDt); d <= lastDt; d.setDate(d.getDate() + 1)) {
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            const rec = map.get(iso) || { rev: 0, count: 0 };
            const label = d.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" });
            cells.push({ iso, rev: rec.rev, count: rec.count, lvl: lvl(rec.rev), tip: `${label}: ${money(rec.rev, main)} · ${rec.count} ${plural(rec.count, "заказ", "заказа", "заказов")}` });
        }
        const weeks = [];
        for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
        const dayLbls = ["Пн", "", "Ср", "", "Пт", "", "Вс"];
        const compact = weeks.length > 20;
        let prevMonth = -1;
        const weekMonths = weeks.map((wk) => {
            const firstReal = wk.find((c) => c);
            if (!firstReal) return "";
            const m = +firstReal.iso.slice(5, 7) - 1;
            if (m !== prevMonth) { prevMonth = m; return MONTHS_SHORT[m] || ""; }
            return "";
        });

        return `<div class="panel hm-panel ${compact ? "compact" : ""}" style="margin-bottom:14px">
            <div class="panel-h hm-head">
                <div class="ic tint-green">${icon("sparkle")}</div>
                <div class="grow"><div class="t">Карта активности продаж</div><div class="s" id="hm-tip">Наведите или нажмите на клетку дня</div></div>
                <div class="hm-badges">
                    <span class="hm-b hot">🔥 Серия: ${curStreak} ${plural(curStreak, "день", "дня", "дней")}</span>
                    <span class="hm-b">Рекорд: ${bestStreak}</span>
                    <span class="hm-b">Активных: ${activeDays}/${byDay.length}</span>
                </div>
            </div>
            <div class="hm-wrap">
                <div class="hm-days"><span class="hm-m-pad"></span>${dayLbls.map((d) => `<span>${d}</span>`).join("")}</div>
                <div class="hm-grid">
                    ${weeks.map((wk, wi) => `<div class="hm-col"><span class="hm-m">${esc(weekMonths[wi])}</span>${wk.map((c) => c
                        ? `<button type="button" class="hm-cell l${c.lvl}" data-hm="${esc(c.tip)}" title="${esc(c.tip)}" aria-label="${esc(c.tip)}"></button>`
                        : `<span class="hm-cell empty"></span>`).join("")}</div>`).join("")}
                </div>
            </div>
            <div class="hm-legend"><span>Меньше</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>Больше</span></div>
        </div>`;
    }
    function bindSalesHeatmap() {
        const tip = $("hm-tip");
        if (!tip) return;
        $view.querySelectorAll("[data-hm]").forEach((el) => {
            el.addEventListener("mouseenter", () => { tip.textContent = el.dataset.hm; });
            el.addEventListener("click", () => { haptic("light"); tip.textContent = el.dataset.hm; });
        });
    }

    // ---------- Режим «Отошёл / Отпуск» (AFK) ----------
    function afkPillText() {
        const a = state.afk;
        if (!a || !a.active) return "Отошёл";
        if (a.until) {
            const m = Math.max(1, Math.ceil((a.until * 1000 - Date.now()) / 60000));
            return m >= 60 ? `AFK · ${Math.floor(m / 60)}ч ${m % 60 ? `${m % 60}м` : ""}` : `AFK · ${m}м`;
        }
        return "AFK · вкл";
    }
    function syncAfkPill() {
        const btn = $("top-afk"), txt = $("top-afk-txt");
        if (btn) btn.classList.toggle("on", !!(state.afk && state.afk.active));
        if (txt) txt.textContent = afkPillText();
        const sBtn = $("set-top-afk");
        if (sBtn) {
            sBtn.classList.toggle("primary", !!(state.afk && state.afk.active));
            const sp = sBtn.querySelector("span");
            if (sp) sp.textContent = state.afk && state.afk.active ? "Отошёл · вкл" : "Отошёл";
        }
    }
    setInterval(() => {
        if (state.afk && state.afk.active) {
            if (state.afk.until && Date.now() >= state.afk.until * 1000) state.afk.active = false;
            syncAfkPill();
        }
    }, 30000);

    async function openAfkSheet() {
        haptic("light");
        const headHtml = `<div class="head"><div class="ic tint-amber" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("pause")}</div>
            <div style="flex:1;min-width:0"><div class="title">Режим «Отошёл / Отпуск»</div><div class="sub">Временный автоответ новым сообщениям в чате</div></div></div>`;
        const sh = openSheet(`<div class="detail" id="afk-root">${headHtml}${sk(60, 10, 14)}${sk(160, 0, 14)}</div>`);
        const box = sh.querySelector("#afk-root");
        let d;
        try { d = await api("/api/afk"); state.afk = d; syncAfkPill(); }
        catch (e) {
            if (box.isConnected) {
                const needRestart = e.status === 404 || /не найден/i.test(String(e.message || ""));
                box.innerHTML = `${headHtml}${needRestart
                    ? `<div class="warn-box">${icon("refresh")}<div><p>Сервер Cardinal ещё работает на старой версии в памяти. Перезапустите Cardinal (кнопка ниже или Start.bat), чтобы заработал режим «Отошёл».</p></div></div>
                       <button type="button" class="btn" id="afk-rst" style="margin-top:10px">${icon("power")}<span>Перезапустить Cardinal</span></button>`
                    : errorBox(e)}`;
                const rb = box.querySelector("#afk-rst");
                if (rb) rb.addEventListener("click", () => { closeSheet(); restartSheet(); });
            }
            return;
        }
        if (!box.isConnected) return;

        let chosenMin = 30;
        const minsUntilMorning = () => {
            const now = new Date(), t = new Date(now);
            t.setHours(9, 0, 0, 0);
            if (t <= now) t.setDate(t.getDate() + 1);
            return Math.max(30, Math.round((t - now) / 60000));
        };
        const presets = [[15, "15 мин"], [30, "30 мин"], [60, "1 час"], [180, "3 часа"], [minsUntilMorning(), "До 09:00"], [0, "Без таймера"]];
        const retPreview = (m) => m > 0 ? `в ${new Date(Date.now() + m * 60000).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}` : "в ближайшее время";

        box.innerHTML = `${headHtml}
            ${d.active ? `<div class="afk-active-card">
                <div class="af-t">Режим активен · вернётесь ${esc(d.return_label)}</div>
                <div class="af-s">Отправлено автоответов: ${num(d.sent || 0, 0)} · пауза на один чат: ${d.cooldown} мин</div>
                <button type="button" class="btn" id="afk-off" style="margin-top:10px">${icon("check")}<span>Я вернулся — выключить</span></button>
            </div>` : ""}
            <div class="list" style="margin-bottom:10px">
                <div class="field"><label>На сколько отходите</label>
                    <div class="chips" id="afk-mins">${presets.map(([m, l]) => `<button type="button" class="chip ${m === chosenMin ? "active" : ""}" data-am="${m}">${l}</button>`).join("")}</div>
                </div>
                <div class="field"><label for="afk-msg">Текст автоответа</label>
                    <textarea id="afk-msg" rows="4" maxlength="1000">${esc(d.message || "")}</textarea>
                    <div class="vars">
                        <button type="button" class="var" data-ai="$username"><code>$username</code><span>ник покупателя</span></button>
                        <button type="button" class="var" data-ai="$return_time"><code>$return_time</code><span>время возвращения</span></button>
                    </div>
                    <div class="tpl-preview" id="afk-prev"></div>
                </div>
                <div class="field"><label for="afk-cd">Не повторять в одном чате чаще, чем раз в (мин)</label>
                    <input type="number" id="afk-cd" min="1" max="1440" value="${esc(d.cooldown || 15)}">
                </div>
            </div>
            <button type="button" class="btn" id="afk-on">${icon("pause")}<span>${d.active ? "Обновить таймер и текст" : "Включить режим «Отошёл»"}</span></button>`;

        const ta = box.querySelector("#afk-msg"), prev = box.querySelector("#afk-prev");
        const syncPrev = () => {
            const raw = (ta.value || "").replace(/\$return_time/g, retPreview(chosenMin));
            prev.innerHTML = tplPreviewHtml(raw);
        };
        syncPrev();
        ta.addEventListener("input", syncPrev);
        box.querySelectorAll("[data-am]").forEach((b) => b.addEventListener("click", () => {
            chosenMin = +b.dataset.am;
            box.querySelectorAll("[data-am]").forEach((x) => x.classList.toggle("active", x === b));
            syncPrev();
        }));
        box.querySelectorAll("[data-ai]").forEach((b) => b.addEventListener("click", () => {
            const v = b.dataset.ai, s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? ta.value.length;
            ta.setRangeText(v, s, e, "end"); ta.focus(); syncPrev();
        }));
        const offBtn = box.querySelector("#afk-off");
        if (offBtn) offBtn.addEventListener("click", async () => {
            offBtn.disabled = true;
            try {
                state.afk = await api("/api/afk", { method: "POST", body: { active: false } });
                syncAfkPill(); toast("С возвращением! Режим «Отошёл» выключен"); closeSheet();
            } catch (err) { toast(err.message, "err"); offBtn.disabled = false; }
        });
        box.querySelector("#afk-on").addEventListener("click", async (e) => {
            const btn = e.currentTarget; btn.disabled = true;
            try {
                state.afk = await api("/api/afk", {
                    method: "POST",
                    body: { active: true, minutes: chosenMin, message: ta.value, cooldown: +box.querySelector("#afk-cd").value || 15 },
                });
                syncAfkPill();
                toast(`Режим «Отошёл» включён (${state.afk.return_label})`);
                closeSheet();
            } catch (err) { toast(err.message, "err"); btn.disabled = false; }
        });
    }

    // ---------- Напоминания по чатам и заказам ----------
    const REM_KEY = "cp_reminders_v1";
    function loadReminders() {
        try { const a = JSON.parse(localStorage.getItem(REM_KEY) || "[]"); return Array.isArray(a) ? a : []; }
        catch (e) { return []; }
    }
    function saveReminders(list) {
        try { localStorage.setItem(REM_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
        updateRemindersBadge();
    }
    function updateRemindersBadge() {
        const cnt = loadReminders().filter((r) => !r.done).length;
        const dot = $("top-rem-cnt");
        if (dot) { dot.textContent = cnt > 9 ? "9+" : String(cnt); dot.hidden = !cnt; }
    }
    function openReminderTarget(r) {
        if (r.kind === "order" && r.orderId) { selectedOrderId = r.orderId; setTab("orders"); }
        else if (r.chatId) openChatFromPlugin(r.chatId, r.chatName || "Чат");
    }
    function showReminderPopup(r) {
        if (document.querySelector(`[data-rem-pop="${r.id}"]`)) return;
        playAlertSound("order");
        if (getPushOn() && typeof Notification !== "undefined" && Notification.permission === "granted") {
            try {
                const n = new Notification(`Напоминание: ${r.title}`, { body: r.note || "Пора проверить", icon: "/static/logo.svg", tag: `rem-${r.id}` });
                n.onclick = () => { window.focus(); openReminderTarget(r); n.close(); };
            } catch (e) {}
        }
        const pop = document.createElement("div");
        pop.className = "rem-pop";
        pop.dataset.remPop = r.id;
        pop.innerHTML = `<div class="rp-top"><span class="ic tint-amber">${icon("clock")}</span>
            <div class="rp-b"><div class="rp-t">${esc(r.title)}</div><div class="rp-s">${esc(r.note || "Сработало напоминание")}</div></div>
            <button type="button" class="icon-btn rp-x" aria-label="Закрыть">${icon("check")}</button></div>
            <div class="rp-acts">
                <button type="button" class="btn-sm primary rp-go">${icon("external")}<span>Открыть</span></button>
                <button type="button" class="btn-sm rp-snz">+15 мин</button>
                <button type="button" class="btn-sm rp-done">Готово</button>
            </div>`;
        document.body.append(pop);
        requestAnimationFrame(() => pop.classList.add("show"));
        const markDone = () => {
            const list = loadReminders().filter((x) => x.id !== r.id);
            saveReminders(list);
            pop.classList.remove("show");
            setTimeout(() => pop.remove(), 220);
        };
        pop.querySelector(".rp-go").addEventListener("click", () => { openReminderTarget(r); markDone(); });
        pop.querySelector(".rp-snz").addEventListener("click", () => {
            const list = loadReminders().map((x) => x.id === r.id ? { ...x, dueAt: Date.now() + 15 * 60000, fired: false } : x);
            saveReminders(list);
            toast("Отложено на 15 минут");
            pop.classList.remove("show");
            setTimeout(() => pop.remove(), 220);
        });
        pop.querySelector(".rp-done").addEventListener("click", markDone);
        pop.querySelector(".rp-x").addEventListener("click", markDone);
    }
    setInterval(() => {
        if (!booted) return;
        const list = loadReminders();
        let changed = false;
        const now = Date.now();
        for (const r of list) {
            if (!r.done && !r.fired && r.dueAt <= now) {
                r.fired = true; changed = true;
                showReminderPopup(r);
            }
        }
        if (changed) saveReminders(list);
    }, 10000);

    function openReminderSheet(ctx) {
        haptic("light");
        let mins = 30;
        const presets = [[10, "10 мин"], [15, "15 мин"], [30, "30 мин"], [60, "1 час"], [180, "3 часа"]];
        const sh = openSheet(`<div class="detail">
            <div class="head"><div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("clock")}</div>
                <div style="flex:1;min-width:0"><div class="title">Поставить напоминание</div><div class="sub">${esc(ctx.title)}</div></div></div>
            <div class="list" style="margin-bottom:12px">
                <div class="field"><label>Через сколько напомнить</label>
                    <div class="chips" id="rm-pre">${presets.map(([m, l]) => `<button type="button" class="chip ${m === mins ? "active" : ""}" data-rm="${m}">${l}</button>`).join("")}</div>
                    <input type="number" id="rm-min" min="1" max="10080" value="${mins}" style="margin-top:8px" placeholder="Или введите минуты вручную">
                </div>
                <div class="field"><label for="rm-note">Заметка</label>
                    <input type="text" id="rm-note" maxlength="160" value="${esc(ctx.defaultNote || "")}" placeholder="Что нужно проверить?">
                </div>
            </div>
            <button type="button" class="btn" id="rm-save">${icon("check")}<span>Напомнить через <b id="rm-lbl">30 мин</b></span></button>
        </div>`);
        const minIn = sh.querySelector("#rm-min"), lbl = sh.querySelector("#rm-lbl");
        const syncLbl = () => {
            const m = Math.max(1, parseInt(minIn.value, 10) || 1);
            mins = m;
            lbl.textContent = m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60 ? `${m % 60} мин` : ""}` : `${m} мин`;
        };
        sh.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => {
            minIn.value = b.dataset.rm;
            sh.querySelectorAll("[data-rm]").forEach((x) => x.classList.toggle("active", x === b));
            syncLbl();
        }));
        minIn.addEventListener("input", () => {
            sh.querySelectorAll("[data-rm]").forEach((x) => x.classList.toggle("active", x.dataset.rm === minIn.value));
            syncLbl();
        });
        sh.querySelector("#rm-save").addEventListener("click", () => {
            syncLbl();
            const list = loadReminders();
            list.push({
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                title: ctx.title,
                note: sh.querySelector("#rm-note").value.trim() || ctx.defaultNote || "",
                kind: ctx.kind,
                orderId: ctx.orderId || null,
                chatId: ctx.chatId || null,
                chatName: ctx.chatName || "",
                dueAt: Date.now() + mins * 60000,
                done: false,
                fired: false,
            });
            saveReminders(list);
            toast(`Напоминание поставлено на ${new Date(Date.now() + mins * 60000).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`);
            closeSheet();
        });
    }

    function openRemindersListSheet() {
        haptic("light");
        const sh = openSheet(`<div class="detail" id="rm-list-root"></div>`);
        const draw = () => {
            const list = loadReminders().filter((r) => !r.done).sort((a, b) => a.dueAt - b.dueAt);
            const box = sh.querySelector("#rm-list-root");
            box.innerHTML = `<div class="head"><div class="ic tint-blue" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("clock")}</div>
                <div style="flex:1;min-width:0"><div class="title">Напоминания</div><div class="sub">Срабатывают со звуком и уведомлением, пока открыто приложение</div></div></div>
                ${list.length ? `<div class="list">${list.map((r) => {
                    const leftMin = Math.max(0, Math.round((r.dueAt - Date.now()) / 60000));
                    const whenStr = new Date(r.dueAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
                    return `<div class="item clickable" data-rg="${esc(r.id)}">
                        <div class="ic tint-${r.kind === "order" ? "amber" : "blue"}">${icon(r.kind === "order" ? "box" : "chat")}</div>
                        <div class="body"><div class="t">${esc(r.title)}</div><div class="s">${esc(r.note || "")} · в ${whenStr} (${leftMin ? `через ${leftMin} мин` : "сейчас"})</div></div>
                        <button type="button" class="tpl-del" data-rdel="${esc(r.id)}" title="Удалить">${icon("trash")}</button>
                    </div>`;
                }).join("")}</div>` : `<div class="empty-sm">Активных напоминаний нет. Поставьте их прямо в заказе или в чате с покупателем.</div>`}`;
            box.querySelectorAll("[data-rg]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-rdel]")) return;
                const r = list.find((x) => x.id === el.dataset.rg);
                if (r) { closeSheet(); openReminderTarget(r); }
            }));
            box.querySelectorAll("[data-rdel]").forEach((b) => b.addEventListener("click", () => {
                saveReminders(loadReminders().filter((x) => x.id !== b.dataset.rdel));
                toast("Напоминание удалено");
                draw();
            }));
        };
        draw();
    }

    // ---------- Защита от опечатки в цене (Сторож цен) ----------
    function priceAnomaly(oldPrice, newPrice, cur = "₽") {
        const oldP = Number(oldPrice), newP = Number(newPrice);
        if (!(oldP > 0) || !(newP > 0)) return null;
        const ratio = newP / oldP;
        if (ratio <= 0.55) {
            const dropPct = Math.round((1 - ratio) * 100);
            return {
                level: "danger",
                short: `Цена ниже на ${dropPct}% (${money(oldP, cur)} → ${money(newP, cur)}) — проверьте, нет ли опечатки!`,
                confirm: `⚠️ Сторож цен: вы снижаете цену на ${dropPct}%!\n\nБыло: ${money(oldP, cur)}\nСтанет: ${money(newP, cur)}\n\nВы точно уверены, что это не опечатка?`,
            };
        }
        if (ratio >= 5) {
            const mult = Math.round(ratio * 10) / 10;
            return {
                level: "warn",
                short: `Цена выше в ${mult}× (${money(oldP, cur)} → ${money(newP, cur)}) — проверьте нолики!`,
                confirm: `⚠️ Сторож цен: цена вырастает в ${mult} раза!\n\nБыло: ${money(oldP, cur)}\nСтанет: ${money(newP, cur)}\n\nВы точно хотите сохранить такую цену?`,
            };
        }
        return null;
    }

    // ---------- Здоровье системы (System Doctor) ----------
    function openDoctorSheet() {
        haptic("light");
        const headHtml = `<div class="head"><div class="ic tint-green" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("shield")}</div>
            <div style="flex:1;min-width:0"><div class="title">Здоровье системы</div><div class="sub">Пинг, туннель, ресурсы и состояние Cardinal+</div></div></div>`;
        const sh = openSheet(`<div class="detail" id="doc-root">${headHtml}${sk(68, 10, 15)}${sk(74, 10, 15)}${sk(210, 0, 15)}</div>`);
        const box = sh.querySelector("#doc-root");

        const load = async () => {
            if (!box || !box.isConnected) return;
            box.innerHTML = `${headHtml}<div class="doc-loading">${sk(64, 10, 15)}${sk(76, 10, 15)}${sk(210, 0, 15)}</div>`;
            let d;
            try { d = await api("/api/doctor"); }
            catch (e) {
                if (box.isConnected) {
                    const needRestart = e.status === 404 || /не найден/i.test(String(e.message || ""));
                    box.innerHTML = `${headHtml}${needRestart
                        ? `<div class="warn-box">${icon("refresh")}<div><p>Сервер Cardinal ещё работает на старой версии в памяти. Перезапустите Cardinal, чтобы заработала диагностика системы.</p></div></div>
                           <button type="button" class="btn" id="doc-rst" style="margin-top:10px">${icon("power")}<span>Перезапустить Cardinal</span></button>`
                        : errorBox(e)}`;
                    const rb = box.querySelector("#doc-rst");
                    if (rb) rb.addEventListener("click", () => { closeSheet(); restartSheet(); });
                }
                return;
            }
            if (!box.isConnected) return;

            const verdict = d.status === "ok"
                ? { t: "Система работает отлично", s: `Все ${d.ok_count} из ${d.total_checks} проверок пройдены`, ic: "check" }
                : d.status === "warn"
                ? { t: "Есть незначительные замечания", s: `Пройдено ${d.ok_count} из ${d.total_checks} проверок`, ic: "alert" }
                : { t: "Обнаружены проблемы со связью", s: `Пройдено ${d.ok_count} из ${d.total_checks} проверок`, ic: "alert" };

            const r = d.resources || {};
            const resCard = (label, val, sub, pct) => {
                const p = pct == null ? 0 : Math.max(4, Math.min(100, Math.round(pct)));
                const cls = pct >= 85 ? "bad" : pct >= 70 ? "warn" : "ok";
                return `<div class="doc-res">
                    <div class="dr-top"><span>${label}</span><b class="tnum">${esc(val)}</b></div>
                    <div class="dr-bar ${cls}"><i style="width:${p}%"></i></div>
                    <div class="dr-sub">${esc(sub)}</div>
                </div>`;
            };

            const resHtml = `<div class="doc-res-grid">
                ${resCard("CPU", r.cpu != null ? `${r.cpu}%` : "—", "Нагрузка процессора", r.cpu)}
                ${resCard("Память", r.ram_pct != null ? `${r.ram_pct}%` : "—", r.proc_mb != null ? `Cardinal: ${r.proc_mb} МБ · ${r.ram_used_gb}/${r.ram_total_gb} ГБ` : "Недоступно", r.ram_pct)}
                ${resCard("Диск", r.disk_free_gb != null ? `${r.disk_free_gb} ГБ` : "—", r.disk_total_gb != null ? `Свободно из ${r.disk_total_gb} ГБ` : "Недоступно", r.disk_pct)}
            </div>`;

            const checksHtml = (d.checks || []).map((c) => `
                <div class="doc-row st-${esc(c.status)}">
                    <span class="doc-dot ${esc(c.status)}"></span>
                    <div class="doc-b"><div class="doc-t">${esc(c.title)}</div><div class="doc-h">${esc(c.hint || "")}</div></div>
                    <span class="doc-v tnum">${esc(c.value || "")}</span>
                </div>`).join("");

            box.innerHTML = `${headHtml}
                <div class="doc-hero st-${esc(d.status)}">
                    <span class="dh-ic">${icon(verdict.ic)}</span>
                    <div class="dh-b"><div class="dh-t">${verdict.t}</div><div class="dh-s">${verdict.s} · Cardinal+ v${esc(d.plus_version)} · Python ${esc(d.python)}</div></div>
                </div>
                ${resHtml}
                <div class="doc-list">${checksHtml}</div>
                <div class="doc-meta muted">ОС: ${esc(d.os)} · Аптайм: ${uptime(d.uptime)}</div>
                <div class="doc-acts">
                    <button type="button" class="btn-sm primary" id="doc-recheck">${icon("refresh")}<span>Проверить ещё раз</span></button>
                    <button type="button" class="btn-sm" id="doc-copy">${icon("layers")}<span>Скопировать отчёт</span></button>
                    <button type="button" class="btn-sm" id="doc-logs">${icon("file")}<span>Логи</span></button>
                </div>`;

            box.querySelector("#doc-recheck").addEventListener("click", () => { haptic("light"); load(); });
            box.querySelector("#doc-copy").addEventListener("click", async () => {
                try { await navigator.clipboard.writeText(d.report || ""); toast("Диагностический отчёт скопирован (без секретов)"); }
                catch (e) { toast("Не удалось скопировать", "err"); }
            });
            box.querySelector("#doc-logs").addEventListener("click", () => { closeSheet(); push({ type: "logs" }); });
        };
        load();
    }

    // ---------- Живые логи Cardinal ----------
    const LG_PS = [50, 100, 200];
    let logLevel = "", logQ = "", logLive = true, logsPage = 1, logsPs = lsPageSize("cp_ps_logs", LG_PS, 50);
    async function renderLogs(screen, alive) {
        const right = () => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn-sm ${logLive ? "primary" : ""}" id="lg-live">${icon("sparkle")}<span>${logLive ? "Живой поток" : "Пауза"}</span></button>
            <button type="button" class="btn-sm" id="lg-copy" title="Скопировать видимые строки">${icon("layers")}<span>Копировать</span></button>
            <button type="button" class="btn-sm" id="lg-dl" title="Скачать очищенный лог">${icon("upload")}<span>Скачать</span></button>
        </div>`;
        const head = (sub = "logs/log.log · секреты и токены скрыты автоматически") => backLink() + pageHead("Живые логи Cardinal", sub, right());
        if (!screen.keep) paint(head() + sk(44) + sk(420));

        let lastEntries = [];
        const fetchLogs = () => api(`/api/logs?level=${encodeURIComponent(logLevel)}&q=${encodeURIComponent(logQ)}&limit=300`);
        let d;
        try { d = await fetchLogs(); }
        catch (e) { if (alive()) paint(head() + errorBox(e)); return; }
        if (!alive()) return;
        screen.keep = false;
        lastEntries = d.entries || [];

        const fmtSize = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`;
        const LVL_LBL = { E: "ERR", W: "WARN", I: "INFO", D: "DBG" };
        const chipsHtml = (c) => {
            const list = [["", "Все", c[""] || 0], ["E", "Ошибки", c.E || 0], ["W", "Предупреждения", c.W || 0], ["I", "Инфо", c.I || 0], ["D", "Отладка", c.D || 0]];
            return list.map(([v, l, n]) => `<button type="button" class="chip ${v === logLevel ? "active" : ""}" data-ll="${v}">${l}<span class="n">${n}</span></button>`).join("");
        };
        const rowsHtml = (entries) => entries.length
            ? `<div class="log-console">${entries.map((e) => `<div class="log-row lvl-${esc(e.lvl)}">
                <span class="log-lvl ${esc(e.lvl)}">${LVL_LBL[e.lvl] || esc(e.lvl)}</span>
                <span class="log-ts tnum">${esc(e.ts)}</span>
                <span class="log-src">${esc(e.src)}</span>
                <span class="log-msg">${esc(e.msg)}</span>
            </div>`).join("")}</div>`
            : emptyBox("file", "Записей нет", logQ || logLevel ? "Попробуйте изменить фильтр или поиск" : "Файл лога пока пуст.");

        const drawBody = () => {
            const bodyEl = $("lg-body");
            if (!bodyEl) return;
            if (!lastEntries.length) { bodyEl.innerHTML = rowsHtml([]); return; }
            const pg = paginate(lastEntries, logsPage, logsPs); logsPage = pg.page;
            bodyEl.innerHTML = rowsHtml(pg.slice) + pagerHtml("lg", pg, logsPs, LG_PS);
            bindPager(bodyEl, "lg", (p) => { logsPage = p; drawBody(); }, (s) => { logsPs = s; logsPage = 1; lsSet("cp_ps_logs", String(s)); drawBody(); }, bodyEl);
        };

        paint(`${head(`logs/log.log · ${fmtSize(d.size || 0)} · секреты скрыты автоматически`)}
            <div class="toolbar">
                <label class="search">${icon("search")}<input id="lg-q" type="search" placeholder="Поиск по тексту, файлу или времени…" value="${esc(logQ)}" autocomplete="off"></label>
                <div class="chips" id="lg-chips">${chipsHtml(d.counts || {})}</div>
            </div>
            <div id="lg-body"></div>`);
        drawBody();

        const bindChips = () => {
            $view.querySelectorAll("[data-ll]").forEach((b) => b.addEventListener("click", () => {
                logLevel = b.dataset.ll;
                logsPage = 1;
                haptic("light");
                screen.keep = true;
                renderLogs(screen, alive);
            }));
        };
        bindChips();

        let qt;
        $("lg-q").addEventListener("input", (e) => {
            clearTimeout(qt);
            qt = setTimeout(() => {
                logQ = e.target.value;
                logsPage = 1;
                screen.keep = true;
                renderLogs(screen, alive).then(() => {
                    const i = $("lg-q");
                    if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
                });
            }, 320);
        });
        $("lg-live").addEventListener("click", () => {
            logLive = !logLive;
            haptic("light");
            const b = $("lg-live");
            if (b) { b.classList.toggle("primary", logLive); b.querySelector("span").textContent = logLive ? "Живой поток" : "Пауза"; }
            toast(logLive ? "Автообновление логов включено" : "Автообновление на паузе");
        });
        $("lg-copy").addEventListener("click", async () => {
            const text = [...lastEntries].reverse().map((e) => `[${e.ts}][${e.src}] ${e.lvl}: ${e.msg}`).join("\n");
            if (!text) { toast("Нечего копировать", "err"); return; }
            try { await navigator.clipboard.writeText(text); toast(`Скопировано строк: ${lastEntries.length}`); }
            catch (e) { toast("Не удалось скопировать в буфер", "err"); }
        });
        $("lg-dl").addEventListener("click", async () => {
            try {
                const r = await api(`/api/logs?level=${encodeURIComponent(logLevel)}&q=${encodeURIComponent(logQ)}&limit=1500&raw=1`);
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([r.raw || ""], { type: "text/plain;charset=utf-8" }));
                a.download = `cardinal-log-${new Date().toISOString().slice(0, 10)}.log`;
                document.body.append(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(a.href), 2000);
                toast("Лог сохранён (секреты скрыты)");
            } catch (err) { toast(err.message, "err"); }
        });

        let busy = false;
        const tid = setInterval(async () => {
            if (!alive()) return clearInterval(tid);
            if (!logLive || document.hidden || busy || navigator.onLine === false) return;
            const sel = window.getSelection && String(window.getSelection());
            if (sel && sel.length) return;
            busy = true;
            try {
                const fresh = await fetchLogs();
                if (!alive()) return;
                lastEntries = fresh.entries || [];
                drawBody();
                const chipsEl = $("lg-chips");
                if (chipsEl) { chipsEl.innerHTML = chipsHtml(fresh.counts || {}); bindChips(); }
            } catch (e) {} finally { busy = false; }
        }, 2500);
        chatTimers.push(tid);
    }

    // ---------- Лоты ----------
    let lotsFilter = "";
    let lotsQuery = "";
    let lotsGame = "";
    let lotsSub = "";
    let lotsAuto = "";
    let lotsStock = "";
    let lotsServer = "";
    let lotsPriceMin = "";
    let lotsPriceMax = "";
    let lotsSort = "";
    let lotsFiltersOpen = false;
    const LT_PS = [25, 50, 100];
    let lotsPage = 1, lotsPs = lsPageSize("cp_ps_lots", LT_PS, 50);
    const collapsedGames = new Set();
    let lotsData = null;
    let lotsSyncTimer = null;
    let lotsRaiseTimer = null;
    let lotsRaiseSkew = 0;      // Date.now()/1000 - server_time
    let lotsRaiseRefreshAt = 0;
    let lotsRaiseRefreshBusy = false;

    const stripRaiseFields = (games) => (games || []).map(({ next_raise, last_raise, ...rest }) => rest);
    const fmtRaiseDuration = (sec) => {
        const s = Math.max(0, Math.floor(sec));
        if (s >= 3600) {
            const h = Math.floor(s / 3600);
            const m = Math.floor((s % 3600) / 60);
            return m ? `${h} ч ${m} м` : `${h} ч`;
        }
        if (s >= 60) {
            const m = Math.floor(s / 60);
            const rem = s % 60;
            return `${m} м ${String(rem).padStart(2, "0")} с`;
        }
        return `${s} с`;
    };
    const fmtClockTime = (unixSec) => new Date(unixSec * 1000).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const computeRaiseView = (tsStr, autoOn, activeCnt, nowSec, forSheet = false) => {
        if (!(Number(activeCnt) > 0)) {
            return forSheet
                ? { hidden: false, cls: "off", text: "Лот выключен", pending: false }
                : { hidden: true, cls: "", text: "", pending: false };
        }
        if (!autoOn) {
            return forSheet
                ? { hidden: false, cls: "off", text: "Выключено", pending: false }
                : { hidden: true, cls: "off", text: "", pending: false };
        }
        if (tsStr !== "" && tsStr != null && !Number.isNaN(Number(tsStr))) {
            const left = Math.ceil(Number(tsStr) - nowSec);
            if (left > 0) return { hidden: false, cls: left <= 300 ? "soon" : "", text: `через ${fmtRaiseDuration(left)}`, pending: false };
            return { hidden: false, cls: "soon", text: "скоро…", pending: true };
        }
        return { hidden: false, cls: "soon", text: "в очереди…", pending: true };
    };
    const raisePillHtml = (g, autoRaise) => {
        const nowSec = Date.now() / 1000 - lotsRaiseSkew;
        const v = computeRaiseView(g.next_raise ?? "", autoRaise, g.active, nowSec, false);
        const tip = g.last_raise ? `Последнее поднятие в ${fmtClockTime(g.last_raise)}` : "Время до автоподнятия категории на FunPay";
        return `<span class="raise-pill${v.cls ? " " + v.cls : ""}" data-raise-game="${g.id}" data-raise-ts="${g.next_raise ?? ""}" data-raise-active="${g.active}" data-raise-auto="${autoRaise ? "1" : "0"}" title="${esc(tip)}"${v.hidden ? " hidden" : ""}>${icon("up")}<span class="rp-txt tnum">${esc(v.text)}</span></span>`;
    };
    const applyRaiseDataInPlace = (data) => {
        if (!data) return;
        if (data.server_time) lotsRaiseSkew = Date.now() / 1000 - data.server_time;
        const autoOn = data.auto_raise !== false;
        const byGame = new Map();
        for (const g of data.games || []) byGame.set(String(g.id), g);
        if (lotsData) {
            lotsData.auto_raise = data.auto_raise;
            lotsData.server_time = data.server_time;
            for (const g of lotsData.games || []) {
                const ng = byGame.get(String(g.id));
                if (ng) { g.next_raise = ng.next_raise; g.last_raise = ng.last_raise; }
            }
        }
        document.querySelectorAll("[data-raise-game]").forEach((el) => {
            el.dataset.raiseAuto = autoOn ? "1" : "0";
            const g = byGame.get(String(el.dataset.raiseGame));
            if (g) {
                el.dataset.raiseTs = g.next_raise != null ? String(g.next_raise) : "";
                if (g.last_raise && el.dataset.raiseSheet !== "1") {
                    el.title = `Последнее поднятие в ${fmtClockTime(g.last_raise)}`;
                }
            }
        });
        tickRaisePills(false);
    };
    async function refreshRaiseTimersQuietly() {
        if (lotsRaiseRefreshBusy || document.hidden || (lotsData && lotsData.syncing)) return;
        lotsRaiseRefreshBusy = true;
        lotsRaiseRefreshAt = Date.now();
        try {
            const next = await api("/api/lots");
            applyRaiseDataInPlace(next);
        } catch (e) {}
        finally { lotsRaiseRefreshBusy = false; }
    }
    const tickRaisePills = (allowRefresh = true) => {
        const nowSec = Date.now() / 1000 - lotsRaiseSkew;
        let needsRefresh = false;
        document.querySelectorAll("[data-raise-ts]").forEach((el) => {
            const forSheet = el.dataset.raiseSheet === "1";
            const v = computeRaiseView(el.dataset.raiseTs, el.dataset.raiseAuto === "1", Number(el.dataset.raiseActive || 0), nowSec, forSheet);
            el.hidden = !!v.hidden;
            el.classList.toggle("soon", v.cls === "soon");
            el.classList.toggle("off", v.cls === "off");
            const txt = el.querySelector(".rp-txt");
            if (txt && txt.textContent !== v.text) txt.textContent = v.text;
            if (v.pending && !v.hidden) needsRefresh = true;
        });
        if (allowRefresh && needsRefresh && Date.now() - lotsRaiseRefreshAt > 15000) {
            refreshRaiseTimersQuietly();
        }
    };

    const lotMeta = (l) => [l.server, l.side, l.amount != null ? `в наличии ${num(l.amount, 0)}` : "", l.auto ? "автовыдача FunPay" : ""].filter(Boolean).join(" · ");
    const allLots = (games) => games.flatMap((g) => g.subcategories.flatMap((s) => s.lots.map((l) => ({ ...l, game: g.name, gameId: g.id, sub: s.name, subId: s.id }))));

    async function renderLots(_, alive, refresh = false, preloaded = null) {
        if (lotsSyncTimer) { clearTimeout(lotsSyncTimer); lotsSyncTimer = null; }
        if (lotsRaiseTimer) { clearInterval(lotsRaiseTimer); lotsRaiseTimer = null; }
        const head = (sub = "", right = "") => pageHead("Лоты", sub, right);
        if (!alive()) return;
        const isHardRefresh = refresh === true;
        const isSilent = refresh === "silent";
        const onLotsView = !!$view.querySelector("#lots-reload, #lots-sched");
        if (!preloaded && (!lotsData || isHardRefresh || !onLotsView)) paint(head("Загружаю лоты с FunPay…") + sk(44, 12, 14) + sk(36, 14, 12) + sk(260) + sk(200));
        let d;
        if (preloaded) {
            d = preloaded;
        } else {
            try { d = await api(`/api/lots${isHardRefresh ? "?refresh=1" : ""}`); }
            catch (e) { if (alive()) paint(head() + errorBox(e)); return; }
        }
        if (!alive()) return;
        lotsData = d;
        if (d.server_time) lotsRaiseSkew = Date.now() / 1000 - d.server_time;

        let baselineGamesJson = JSON.stringify(stripRaiseFields(d.games));
        const fmtLotsSub = (data) => {
            const fl = allLots(data.games || []);
            const act = fl.filter((l) => l.active).length;
            const autoOff = data.auto_raise === false ? " · автоподнятие выкл." : "";
            const prog = data.syncing ? (data.sync_total > 0 ? ` · обновляю ${data.sync_done}/${data.sync_total}…` : " · обновляю…") : "";
            return fl.length ? `${fl.length} ${plural(fl.length, "лот", "лота", "лотов")} в ${(data.games || []).length} ${plural((data.games || []).length, "игре", "играх", "играх")} · активно ${act}${autoOff}${prog}` : "";
        };
        const isLotsBusy = () => {
            const ae = document.activeElement;
            const editing = ae && ae !== document.body && $view.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
            return !!(sheetOpen || document.querySelector(".sheet") || lotsSel || editing);
        };
        let pendingApply = null;
        const scheduleLotsPoll = (delay = 3000) => {
            if (!pendingApply && (!lotsData || !lotsData.syncing)) return;
            lotsSyncTimer = setTimeout(async () => {
                if (!alive()) return;
                if (pendingApply) {
                    if (isLotsBusy()) {
                        scheduleLotsPoll(1500);
                        return;
                    }
                    const ready = pendingApply;
                    pendingApply = null;
                    renderLots(null, alive, "silent", ready);
                    return;
                }
                if (document.hidden) {
                    scheduleLotsPoll(delay);
                    return;
                }
                let next;
                try { next = await api("/api/lots"); }
                catch (e) { if (alive()) scheduleLotsPoll(delay); return; }
                if (!alive()) return;
                lotsData = next;
                applyRaiseDataInPlace(next);
                const nextFlat = allLots(next.games || []);
                const subEl = $view.querySelector(".page-head .sub");
                const reloadBtn = $view.querySelector("#lots-reload");
                if (!d.games || !allLots(d.games).length) {
                    if (!nextFlat.length && next.syncing) {
                        if (subEl) subEl.textContent = next.sync_total > 0 ? `Загружаю разделы с FunPay (${next.sync_done}/${next.sync_total})…` : "Загружаю разделы с FunPay…";
                        scheduleLotsPoll(2500);
                        return;
                    }
                    renderLots(null, alive, "silent", next);
                    return;
                }
                if (subEl) subEl.textContent = fmtLotsSub(next);
                if (next.syncing) {
                    if (reloadBtn) reloadBtn.classList.add("spin");
                    scheduleLotsPoll(3000);
                    return;
                }
                if (reloadBtn) reloadBtn.classList.remove("spin");
                if (JSON.stringify(stripRaiseFields(next.games)) !== baselineGamesJson) {
                    if (isLotsBusy()) {
                        pendingApply = next;
                        scheduleLotsPoll(1500);
                        return;
                    }
                    renderLots(null, alive, "silent", next);
                }
            }, delay);
        };

        const games = d.games;
        const flat = allLots(games);
        const activeCnt = flat.filter((l) => l.active).length;
        if (lotsSel) { const ids = new Set(flat.map((l) => l.id)); [...lotsSel].forEach((id) => { if (!ids.has(id)) lotsSel.delete(id); }); }
        document.body.classList.toggle("lots-select", !!lotsSel && !!flat.length);
        const selBtn = flat.length ? (lotsSel ? `<button class="btn-sm primary" id="sel-done">${icon("check")}Готово</button>`
            : `<button class="btn-sm" id="sel-on" title="Выбрать лоты галочками: поменять цены, включить, выключить или удалить">${icon("check")}Выбрать</button>`) : "";
        const right = `<div style="display:flex;gap:8px">${selBtn}${flat.length && !lotsSel && isDesktop() ? `<button class="btn-sm primary" id="bulk-all" title="Изменить цены у всех лотов">${icon("coins")}Цены у всех</button>` : ""}<button class="btn-sm" id="lots-sched" title="Расписание: включать и выключать лоты по времени">${icon("clock")}${isDesktop() ? "<span>Расписание</span>" : ""}</button><button class="icon-btn${d.syncing ? " spin" : ""}" id="lots-reload" aria-label="Обновить">${icon("refresh")}</button></div>`;
        const sub = fmtLotsSub(d);

        const demoBanner = d.demo ? `
            <div class="banner demo-banner">
                <div class="ring" style="background:var(--violet-soft);color:var(--violet)">${icon("sparkle")}</div>
                <div class="grow"><div class="t">Демо-режим</div><div class="s">Лоты выдуманные, FunPay не меняется. Сбросится при перезапуске Cardinal.</div></div>
                <button class="btn-sm" id="demo-off">Выключить</button>
            </div>` : "";

        if (!flat.length) {
            if (d.syncing) {
                const sTxt = d.sync_total > 0 ? `Загружаю разделы с FunPay (${d.sync_done}/${d.sync_total})…` : "Загружаю разделы с FunPay…";
                paint(head(sTxt, right) + sk(44, 12, 14) + sk(36, 14, 12) + sk(260) + sk(200));
                bindLotsCommon(alive);
                scheduleLotsPoll();
                return;
            }
            paint(head("", right) + stockEntryHtml() + (d.errors.length ? `<div class="error-box" style="margin-bottom:12px">${icon("alert")}<div>Часть данных не загрузилась: ${esc(d.errors.join(", "))}</div></div>` : "") +
                emptyBox("tag", "Лотов не найдено", "Здесь появятся ваши лоты с FunPay.<br>Если все лоты выключены, добавьте их раздел вручную ниже.") + addSubBlock());
            bindLotsCommon(alive);
            return;
        }

        // Актуализируем выбранные фильтры, если список игр/разделов изменился
        if (lotsGame && !games.some((g) => String(g.id) === lotsGame)) lotsGame = "";
        const servers = [...new Set(flat.map((l) => l.server).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
        if (lotsServer && !servers.includes(lotsServer)) lotsServer = "";
        const subsForGame = (gid) => {
            const src = gid ? games.filter((g) => String(g.id) === gid) : games;
            const list = src.flatMap((g) => g.subcategories.map((s) => ({ id: String(s.id), name: s.name, game: g.name, count: s.lots.length })));
            const dupNames = new Set(list.filter((x, i, a) => a.findIndex((y) => y.name === x.name) !== i).map((x) => x.name));
            return list.map((x) => ({ ...x, label: !gid && dupNames.has(x.name) ? `${x.name} — ${x.game}` : x.name }));
        };
        if (lotsSub && !subsForGame(lotsGame).some((s) => s.id === lotsSub)) lotsSub = "";
        const subOptionsHtml = (gid) => {
            const items = subsForGame(gid);
            return `<option value="">Все разделы (${items.length})</option>` +
                items.map((s) => `<option value="${esc(s.id)}" ${s.id === lotsSub ? "selected" : ""}>${esc(s.label)} (${s.count})</option>`).join("");
        };

        const SORT_OPTS = [
            ["", "По категории (А–Я)"],
            ["price_asc", "Сначала дешевле"],
            ["price_desc", "Сначала дороже"],
            ["title", "По названию (А–Я)"],
            ["amount_desc", "Больше в наличии"],
            ["active_first", "Сначала активные"],
        ];
        const chips = [["", "Все", flat.length], ["on", "Активные", activeCnt], ["off", "Выключенные", flat.length - activeCnt]];
        if ((isSilent || preloaded) && onLotsView && !quiet) {
            quiet = { id: renderId, y: window.scrollY, first: false };
        }
        paint(`${head(sub, right)}${demoBanner}${stockEntryHtml()}
            <div class="lots-bar">
                <label class="search">${icon("search")}<input id="lq" type="search" placeholder="Поиск по названию, игре, разделу, серверу" value="${esc(lotsQuery)}" autocomplete="off"></label>
                <div class="chips">${chips.map(([v, l, n]) => `<button class="chip ${v === lotsFilter ? "active" : ""}" data-lf="${v}">${l}<span class="n">${n}</span></button>`).join("")}</div>
                <div class="lots-controls">
                    <select id="lots-game" class="lots-sel ${lotsGame ? "active" : ""}" aria-label="Фильтр по игре">
                        <option value="">Все игры (${games.length})</option>
                        ${games.map((g) => `<option value="${esc(g.id)}" ${String(g.id) === lotsGame ? "selected" : ""}>${esc(g.name)} (${g.total})</option>`).join("")}
                    </select>
                    <select id="lots-sort" class="lots-sel ${lotsSort ? "active" : ""}" aria-label="Сортировка лотов">
                        ${SORT_OPTS.map(([v, l]) => `<option value="${v}" ${v === lotsSort ? "selected" : ""}>${l}</option>`).join("")}
                    </select>
                    <button class="btn-sm lots-more-btn ${lotsFiltersOpen ? "open" : ""}" id="lots-more-btn" type="button" aria-expanded="${lotsFiltersOpen}">
                        ${icon("sliders")}<span>Фильтры</span><span class="badge-n" id="lots-fcount" style="display:none"></span>
                    </button>
                </div>
            </div>
            <div class="lots-panel ${lotsFiltersOpen ? "open" : ""}" id="lots-panel">
                <div class="lots-fgrid">
                    <div class="lots-fg">
                        <label for="lots-sub">Раздел</label>
                        <select id="lots-sub">${subOptionsHtml(lotsGame)}</select>
                    </div>
                    <div class="lots-fg">
                        <label for="lots-auto">Автовыдача FunPay</label>
                        <select id="lots-auto">
                            <option value="" ${lotsAuto === "" ? "selected" : ""}>Любая</option>
                            <option value="yes" ${lotsAuto === "yes" ? "selected" : ""}>С автовыдачей</option>
                            <option value="no" ${lotsAuto === "no" ? "selected" : ""}>Без автовыдачи</option>
                        </select>
                    </div>
                    <div class="lots-fg">
                        <label for="lots-stock">Наличие</label>
                        <select id="lots-stock">
                            <option value="" ${lotsStock === "" ? "selected" : ""}>Любое</option>
                            <option value="in" ${lotsStock === "in" ? "selected" : ""}>В наличии</option>
                            <option value="out" ${lotsStock === "out" ? "selected" : ""}>Нет в наличии (0)</option>
                        </select>
                    </div>
                    ${servers.length ? `<div class="lots-fg">
                        <label for="lots-server">Сервер</label>
                        <select id="lots-server">
                            <option value="">Все серверы (${servers.length})</option>
                            ${servers.map((sv) => `<option value="${esc(sv)}" ${sv === lotsServer ? "selected" : ""}>${esc(sv)}</option>`).join("")}
                        </select>
                    </div>` : ""}
                    <div class="lots-fg">
                        <label>Цена</label>
                        <div class="lots-price-row">
                            <input id="lots-pmin" type="number" inputmode="decimal" min="0" step="any" placeholder="От" value="${esc(lotsPriceMin)}">
                            <span class="dash">—</span>
                            <input id="lots-pmax" type="number" inputmode="decimal" min="0" step="any" placeholder="До" value="${esc(lotsPriceMax)}">
                        </div>
                    </div>
                </div>
            </div>
            <div class="lots-status-bar" id="lots-status" style="display:none"></div>
            ${d.errors.length ? `<div class="note" style="margin:-4px 6px 12px">Не загрузилось: ${esc(d.errors.join(", "))}</div>` : ""}
            <div id="lots-list"></div>
            ${lotsSel ? `<div class="selbar" id="selbar">
                <div class="sel-info"><b id="sel-n">0</b><span id="sel-w">выбрано</span><button class="sel-link" id="sel-all">Выбрать все</button></div>
                <div class="sel-acts"><button class="btn-sm primary" id="sel-bulk">${icon("coins")}Цены, вкл/выкл</button>
                    <button class="btn-sm danger-sm" id="sel-del">${icon("trash")}<span class="hide-xs">Удалить</span></button></div>
            </div>` : ""}
            ${d.demo || lotsSel ? "" : addSubBlock()}`);

        const listEl = $("lots-list");
        const statusBar = $("lots-status");
        const fCountEl = $("lots-fcount");
        const moreBtn = $("lots-more-btn");
        let visible = [];   // id лотов, которые сейчас видны (с учётом поиска и фильтра)
        const cb = (attrs, on) => `<input type="checkbox" class="lot-cb" ${attrs} ${on ? "checked" : ""} aria-label="Выбрать">`;
        // галочки игр и разделов: все выбраны / часть / ничего
        const syncSel = () => {
            if (!lotsSel) return;
            listEl.querySelectorAll("[data-sel]").forEach((i) => {
                i.checked = lotsSel.has(+i.dataset.sel);
                i.closest(".lot").classList.toggle("picked", i.checked);
            });
            listEl.querySelectorAll("[data-sel-group]").forEach((i) => {
                const ids = i.dataset.selGroup.split(",").map(Number);
                const n = ids.filter((id) => lotsSel.has(id)).length;
                i.checked = n === ids.length; i.indeterminate = n > 0 && n < ids.length;
            });
            const n = lotsSel.size, nEl = $("sel-n");
            if (!nEl) return;
            nEl.textContent = n;
            $("sel-w").textContent = plural(n, "лот выбран", "лота выбрано", "лотов выбрано");
            const allOn = visible.length && visible.every((id) => lotsSel.has(id));
            $("sel-all").textContent = allOn ? "Снять все" : "Выбрать все";
            ["sel-bulk", "sel-del"].forEach((id) => { $(id).disabled = !n; $(id).style.opacity = n ? 1 : .45; });
        };

        const cmpLots = (a, b) => {
            if (lotsSort === "price_asc") return (Number(a.price) || 0) - (Number(b.price) || 0);
            if (lotsSort === "price_desc") return (Number(b.price) || 0) - (Number(a.price) || 0);
            if (lotsSort === "title") return String(a.title || "").localeCompare(String(b.title || ""), "ru");
            if (lotsSort === "amount_desc") return (b.amount ?? -1) - (a.amount ?? -1);
            if (lotsSort === "active_first") return (b.active ? 1 : 0) - (a.active ? 1 : 0);
            return 0;
        };

        const syncFilterUi = (shownCount) => {
            const extraN = [lotsSub, lotsAuto, lotsStock, lotsServer, lotsPriceMin !== "" || lotsPriceMax !== ""].filter(Boolean).length;
            if (fCountEl) {
                fCountEl.textContent = extraN;
                fCountEl.style.display = extraN ? "" : "none";
            }
            if (moreBtn) moreBtn.classList.toggle("has-filters", extraN > 0);
            const gSel = $("lots-game"); if (gSel) gSel.classList.toggle("active", !!lotsGame);
            const sSel = $("lots-sort"); if (sSel) sSel.classList.toggle("active", !!lotsSort);

            const tags = [];
            if (lotsGame) {
                const g = games.find((x) => String(x.id) === lotsGame);
                if (g) tags.push(["game", `Игра: ${g.name}`]);
            }
            if (lotsSub) {
                const s = subsForGame(lotsGame).find((x) => x.id === lotsSub);
                if (s) tags.push(["sub", `Раздел: ${s.name}`]);
            }
            if (lotsAuto === "yes") tags.push(["auto", "С автовыдачей"]);
            if (lotsAuto === "no") tags.push(["auto", "Без автовыдачи"]);
            if (lotsStock === "in") tags.push(["stock", "В наличии"]);
            if (lotsStock === "out") tags.push(["stock", "Нет в наличии"]);
            if (lotsServer) tags.push(["server", `Сервер: ${lotsServer}`]);
            if (lotsPriceMin !== "" || lotsPriceMax !== "") {
                const pTxt = lotsPriceMin !== "" && lotsPriceMax !== "" ? `${lotsPriceMin}–${lotsPriceMax}`
                    : lotsPriceMin !== "" ? `от ${lotsPriceMin}` : `до ${lotsPriceMax}`;
                tags.push(["price", `Цена: ${pTxt}`]);
            }
            if (lotsSort) {
                const lbl = SORT_OPTS.find(([v]) => v === lotsSort)?.[1];
                if (lbl) tags.push(["sort", lbl]);
            }

            const hasAnything = !!(lotsQuery.trim() || lotsFilter || tags.length);
            if (!statusBar) return;
            if (!hasAnything) {
                statusBar.style.display = "none";
                statusBar.innerHTML = "";
                return;
            }
            statusBar.style.display = "";
            statusBar.innerHTML = `
                <div class="lots-tags">
                    <span>Показано <b>${shownCount}</b> из ${flat.length}</span>
                    ${tags.map(([k, lbl]) => `<span class="lots-tag">${esc(lbl)}<button type="button" data-rm-f="${k}" aria-label="Убрать фильтр">${icon("close")}</button></span>`).join("")}
                </div>
                <button type="button" class="lots-reset-link" id="lots-reset">Сбросить фильтры</button>`;
            statusBar.querySelectorAll("[data-rm-f]").forEach((b) => b.addEventListener("click", () => {
                const k = b.dataset.rmF;
                if (k === "game") { lotsGame = ""; $("lots-game").value = ""; refreshSubSelect(); }
                else if (k === "sub") { lotsSub = ""; $("lots-sub").value = ""; }
                else if (k === "auto") { lotsAuto = ""; $("lots-auto").value = ""; }
                else if (k === "stock") { lotsStock = ""; $("lots-stock").value = ""; }
                else if (k === "server") { lotsServer = ""; const el = $("lots-server"); if (el) el.value = ""; }
                else if (k === "price") { lotsPriceMin = ""; lotsPriceMax = ""; $("lots-pmin").value = ""; $("lots-pmax").value = ""; }
                else if (k === "sort") { lotsSort = ""; $("lots-sort").value = ""; }
                haptic("light");
                draw();
            }));
            const rst = $("lots-reset");
            if (rst) rst.addEventListener("click", resetFilters);
        };

        const refreshSubSelect = () => {
            const subEl = $("lots-sub");
            if (!subEl) return;
            const avail = subsForGame(lotsGame);
            if (lotsSub && !avail.some((s) => s.id === lotsSub)) lotsSub = "";
            subEl.innerHTML = subOptionsHtml(lotsGame);
            subEl.value = lotsSub;
        };

        const resetFilters = () => {
            lotsFilter = ""; lotsQuery = ""; lotsGame = ""; lotsSub = "";
            lotsAuto = ""; lotsStock = ""; lotsServer = "";
            lotsPriceMin = ""; lotsPriceMax = ""; lotsSort = "";
            if ($("lq")) $("lq").value = "";
            if ($("lots-game")) $("lots-game").value = "";
            if ($("lots-sort")) $("lots-sort").value = "";
            if ($("lots-auto")) $("lots-auto").value = "";
            if ($("lots-stock")) $("lots-stock").value = "";
            if ($("lots-server")) $("lots-server").value = "";
            if ($("lots-pmin")) $("lots-pmin").value = "";
            if ($("lots-pmax")) $("lots-pmax").value = "";
            refreshSubSelect();
            $view.querySelectorAll("[data-lf]").forEach((x) => x.classList.toggle("active", x.dataset.lf === ""));
            lotsPage = 1;
            haptic("light");
            draw();
        };

        const draw = () => {
            const q = lotsQuery.trim().toLowerCase();
            const minP = lotsPriceMin !== "" ? parseFloat(String(lotsPriceMin).replace(",", ".")) : NaN;
            const maxP = lotsPriceMax !== "" ? parseFloat(String(lotsPriceMax).replace(",", ".")) : NaN;
            const hasFilter = !!(q || lotsFilter || lotsGame || lotsSub || lotsAuto || lotsStock || lotsServer || !Number.isNaN(minP) || !Number.isNaN(maxP));
            const match = (l, g, s) => {
                if (lotsFilter && (lotsFilter === "on") !== !!l.active) return false;
                if (lotsGame && String(g.id) !== lotsGame) return false;
                if (lotsSub && String(s.id) !== lotsSub) return false;
                if (lotsAuto === "yes" && !l.auto) return false;
                if (lotsAuto === "no" && l.auto) return false;
                if (lotsStock === "in" && !(l.amount == null || l.amount > 0)) return false;
                if (lotsStock === "out" && !(l.amount != null && l.amount <= 0)) return false;
                if (lotsServer && l.server !== lotsServer) return false;
                if (!Number.isNaN(minP) && Number(l.price) < minP) return false;
                if (!Number.isNaN(maxP) && Number(l.price) > maxP) return false;
                if (q && ![l.title, g.name, s.name, l.server, l.side].some((x) => String(x || "").toLowerCase().includes(q))) return false;
                return true;
            };

            const matchedFlat = [];
            for (const g of games) {
                for (const s of g.subcategories) {
                    for (const l of s.lots) {
                        if (match(l, g, s)) matchedFlat.push({ l, g, s });
                    }
                }
            }
            if (lotsSort) matchedFlat.sort((a, b) => cmpLots(a.l, b.l));
            visible = matchedFlat.map((x) => x.l.id);
            const pg = paginate(matchedFlat, lotsPage, lotsPs); lotsPage = pg.page;

            const gMap = new Map();
            for (const { l, g, s } of pg.slice) {
                let ge = gMap.get(g.id);
                if (!ge) { ge = { g, subs: [], sMap: new Map() }; gMap.set(g.id, ge); }
                let se = ge.sMap.get(s.id);
                if (!se) { se = { ...s, lots: [] }; ge.sMap.set(s.id, se); ge.subs.push(se); }
                se.lots.push(l);
            }
            const groups = [...gMap.values()];

            const html = groups.map(({ g, subs }) => {
                const gIds = subs.flatMap((s) => s.lots.map((l) => l.id));
                const collapsed = collapsedGames.has(g.id) && !hasFilter;
                return `
                    <div class="game ${collapsed ? "collapsed" : ""}" data-game="${g.id}">
                        <div class="game-h">
                            ${lotsSel ? `<label class="sel-box" title="Выбрать все лоты ${esc(g.name)}">${cb(`data-sel-group="${gIds.join(",")}"`, false)}</label>` : ""}
                            <button class="game-t" data-collapse="${g.id}">
                                <div class="g-ic" style="background:${gameGradient(g.name)}">${esc((g.name || "?")[0].toUpperCase())}</div>
                                <div style="min-width:0;flex:1"><div class="t">${esc(g.name)}</div><div class="s">активно ${g.active} из ${g.total}${hasFilter && gIds.length !== g.total ? ` · показано ${gIds.length}` : ""}</div></div>
                                ${raisePillHtml(g, d.auto_raise !== false)}
                                <span class="chev rot">${icon("chevron")}</span>
                            </button>
                            ${lotsSel ? "" : `<button class="btn-sm" data-bulk-game="${g.id}">${icon("coins")}Цены</button>`}
                        </div>
                        <div class="game-b">
                            ${subs.map((s) => `
                                ${g.subcategories.length > 1 || s.name ? (lotsSel && subs.length > 1
                                    ? `<label class="sub-l sel-sub">${cb(`data-sel-group="${s.lots.map((l) => l.id).join(",")}"`, false)}${esc(s.name)}</label>`
                                    : `<div class="sub-l">${esc(s.name)}</div>`) : ""}
                                <div class="list">${s.lots.map((l) => `
                                    <div class="item clickable lot ${l.active ? "" : "off"}" data-lot="${l.id}" role="button">
                                        ${lotsSel ? `<span class="sel-box">${cb(`data-sel="${l.id}"`, lotsSel.has(l.id))}</span>` : ""}
                                        <div class="body">
                                            <div class="t"><span class="txt">${esc(l.title)}</span></div>
                                            ${lotMeta(l) ? `<div class="s">${esc(lotMeta(l))}</div>` : ""}
                                        </div>
                                        <div class="price tnum">${money(l.price, l.currency)}</div>
                                        ${lotsSel ? "" : `<span data-stop>${sw(`data-lot-active="${l.id}"`, l.active)}</span>`}
                                    </div>`).join("")}
                                </div>`).join("")}
                        </div>
                    </div>`;
            }).join("");
            listEl.innerHTML = html ? (html + pagerHtml("lt", pg, lotsPs, LT_PS)) : emptyBox("search", "Ничего не нашлось", "Попробуйте другой запрос или сбросьте фильтры");
            syncFilterUi(visible.length);
            bindPager(listEl, "lt", (p) => { lotsPage = p; draw(); }, (s) => { lotsPs = s; lotsPage = 1; lsSet("cp_ps_lots", String(s)); draw(); }, listEl);
            if (!lotsSort || lotsSort === "title") buildAzIndex(listEl); else removeAzIndex();
            if (lotsSel) {
                listEl.querySelectorAll("[data-sel-group]").forEach((i) => i.addEventListener("change", () => {
                    const ids = i.dataset.selGroup.split(",").map(Number);
                    const all = ids.every((id) => lotsSel.has(id));
                    ids.forEach((id) => all ? lotsSel.delete(id) : lotsSel.add(id));
                    haptic("light"); syncSel();
                }));
                syncSel();
            }

            listEl.querySelectorAll("[data-collapse]").forEach((b) => b.addEventListener("click", () => {
                const id = +b.dataset.collapse;
                if (collapsedGames.has(id)) collapsedGames.delete(id); else collapsedGames.add(id);
                b.closest(".game").classList.toggle("collapsed");
                haptic("light");
            }));
            listEl.querySelectorAll("[data-bulk-game]").forEach((b) => b.addEventListener("click", () => {
                const g = games.find((x) => x.id === +b.dataset.bulkGame);
                openBulk({ title: g.name, lots: allLots([g]) }, () => renderLots(null, alive, "silent"));
            }));
            listEl.querySelectorAll("[data-lot]").forEach((el) => el.addEventListener("click", (e) => {
                if (e.target.closest("[data-stop]")) return;
                if (lotsSel) {   // режим выбора: нажатие по лоту ставит или снимает галочку
                    const id = +el.dataset.lot;
                    if (lotsSel.has(id)) lotsSel.delete(id); else lotsSel.add(id);
                    haptic("light"); syncSel();
                    return;
                }
                openLotSheet(flat.find((l) => l.id === +el.dataset.lot), (upd) => {
                    if (upd.deleted) { renderLots(null, alive, "silent"); return; }
                    if (upd.price != null) { renderLots(null, alive, "silent"); return; }  // цена на витрине пересчитается FunPay
                    const l = findLot(games, upd.id);
                    if (l) l.active = upd.active ?? l.active;
                    recount(games);
                    baselineGamesJson = JSON.stringify(stripRaiseFields(games));
                    draw();
                });
            }));
            listEl.querySelectorAll("[data-lot-active]").forEach((inp) => inp.addEventListener("change", async () => {
                const id = +inp.dataset.lotActive;
                haptic("medium");
                inp.disabled = true;
                const row = inp.closest(".lot");
                try {
                    const r = await api(`/api/lots/${id}`, { method: "POST", body: { active: inp.checked } });
                    inp.checked = r.active;
                    const l = findLot(games, id);
                    if (l) l.active = r.active;
                    row.classList.toggle("off", !r.active);
                    recount(games);
                    baselineGamesJson = JSON.stringify(stripRaiseFields(games));
                    const gEl = row.closest(".game");
                    const g = games.find((x) => x.id === +gEl.dataset.game);
                    gEl.querySelector(".game-t .s").textContent = `активно ${g.active} из ${g.total}`;
                    const rp = gEl.querySelector("[data-raise-game]");
                    if (rp) { rp.dataset.raiseActive = String(g.active); tickRaisePills(false); }
                    toast(r.active ? "Лот включён" : "Лот выключен");
                } catch (e) { inp.checked = !inp.checked; toast(e.message, "err"); notify("error"); }
                finally { inp.disabled = false; }
            }));
        };
        draw();

        $view.querySelectorAll("[data-lf]").forEach((c) => c.addEventListener("click", () => {
            lotsFilter = c.dataset.lf; lotsPage = 1; haptic();
            $view.querySelectorAll("[data-lf]").forEach((x) => x.classList.toggle("active", x === c));
            draw();
        }));
        $("lq").addEventListener("input", (e) => { lotsQuery = e.target.value; lotsPage = 1; draw(); });
        $("lots-game").addEventListener("change", (e) => { lotsGame = e.target.value; lotsPage = 1; refreshSubSelect(); haptic("light"); draw(); });
        $("lots-sort").addEventListener("change", (e) => { lotsSort = e.target.value; lotsPage = 1; haptic("light"); draw(); });
        $("lots-more-btn").addEventListener("click", () => {
            lotsFiltersOpen = !lotsFiltersOpen;
            $("lots-panel").classList.toggle("open", lotsFiltersOpen);
            $("lots-more-btn").classList.toggle("open", lotsFiltersOpen);
            $("lots-more-btn").setAttribute("aria-expanded", String(lotsFiltersOpen));
            haptic("light");
        });
        $("lots-sub").addEventListener("change", (e) => { lotsSub = e.target.value; lotsPage = 1; haptic("light"); draw(); });
        $("lots-auto").addEventListener("change", (e) => { lotsAuto = e.target.value; lotsPage = 1; haptic("light"); draw(); });
        $("lots-stock").addEventListener("change", (e) => { lotsStock = e.target.value; lotsPage = 1; haptic("light"); draw(); });
        const svEl = $("lots-server");
        if (svEl) svEl.addEventListener("change", (e) => { lotsServer = e.target.value; lotsPage = 1; haptic("light"); draw(); });
        $("lots-pmin").addEventListener("input", (e) => { lotsPriceMin = e.target.value; lotsPage = 1; draw(); });
        $("lots-pmax").addEventListener("input", (e) => { lotsPriceMax = e.target.value; lotsPage = 1; draw(); });
        const ba = $("bulk-all");
        if (ba) ba.addEventListener("click", () => openBulk({ title: "Все игры", lots: flat }, () => renderLots(null, alive, "silent")));
        // режим выбора
        const so = $("sel-on");
        if (so) so.addEventListener("click", () => { haptic(); lotsSel = new Set(); renderLots(null, alive, "silent", lotsData); });
        const sd = $("sel-done");
        if (sd) sd.addEventListener("click", () => { haptic(); lotsSel = null; document.body.classList.remove("lots-select"); renderLots(null, alive, "silent", lotsData); });
        const sall = $("sel-all");
        if (sall) sall.addEventListener("click", () => {
            const allOn = visible.length && visible.every((id) => lotsSel.has(id));
            visible.forEach((id) => allOn ? lotsSel.delete(id) : lotsSel.add(id));
            haptic("light"); syncSel();
        });
        const picked = () => flat.filter((l) => lotsSel && lotsSel.has(l.id));
        const sb = $("sel-bulk");
        if (sb) sb.addEventListener("click", () => {
            const lots = picked();
            if (!lots.length) return;
            const gamesN = new Set(lots.map((l) => l.gameId)).size;
            openBulk({ title: gamesN === 1 ? `${lots[0].game}: выбранные` : `Выбранные в ${gamesN} ${plural(gamesN, "игре", "играх", "играх")}`, lots },
                () => renderLots(null, alive, "silent"));
        });
        const sdel = $("sel-del");
        if (sdel) sdel.addEventListener("click", async () => {
            const lots = picked();
            if (!lots.length) return;
            const n = lots.length;
            const names = lots.slice(0, 3).map((l) => `• ${l.title.slice(0, 60)}`).join("\n") + (n > 3 ? `\n…и ещё ${n - 3}` : "");
            if (!(await confirmDialog(`Удалить ${n} ${plural(n, "лот", "лота", "лотов")} с FunPay навсегда?\n\n${names}\n\nВернуть их будет нельзя.`))) return;
            let job;
            try { job = (await api("/api/lots/bulk", { method: "POST", body: { ids: lots.map((l) => l.id), op: { kind: "delete" } } })).job; }
            catch (e) { toast(e.message, "err"); notify("error"); return; }
            const sh = openSheet(`<div class="detail" id="bulk"></div>`);
            runBulkProgress(sh, job, { title: "Удаление", lots }, () => renderLots(null, alive, "silent"), true);   // не удалённые останутся выбранными
        });
        bindLotsCommon(alive);
        scheduleLotsPoll();
        tickRaisePills(false);
        lotsRaiseTimer = setInterval(() => {
            if (!alive()) { clearInterval(lotsRaiseTimer); lotsRaiseTimer = null; return; }
            if (!document.hidden) tickRaisePills(true);
        }, 1000);
    }

    // ---------- алфавитный указатель (как в контактах телефона) ----------
    let azCleanup = null;
    function removeAzIndex() {
        if (azCleanup) { azCleanup(); azCleanup = null; }
    }
    function buildAzIndex(listEl) {
        removeAzIndex();
        const games = [...listEl.querySelectorAll(".game[data-game]")];
        const firstByLetter = new Map();
        games.forEach((g) => {
            const name = g.querySelector(".game-t .t")?.textContent.trim() || "";
            const letter = (name[0] || "#").toUpperCase();
            const key = /[A-ZА-ЯЁ]/.test(letter) ? letter : "#";
            if (!firstByLetter.has(key)) firstByLetter.set(key, g);
        });
        if (firstByLetter.size < 2) return;

        const letters = [...firstByLetter.keys()].sort((a, b) => a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b, "ru"));
        const bar = document.createElement("div");
        bar.className = "az-index";
        bar.innerHTML = letters.map((l) => `<button data-az="${esc(l)}">${esc(l)}</button>`).join("");
        const bubble = document.createElement("div");
        bubble.className = "az-bubble";
        document.body.append(bar, bubble);
        document.body.classList.add("has-az");

        let current = null, bubbleTimer;
        const offset = () => isDesktop() ? 80 : 12;
        const setActive = (l) => bar.querySelectorAll("[data-az]").forEach((b) => b.classList.toggle("active", b.dataset.az === l));
        const jump = (l, showBubble) => {
            const el = firstByLetter.get(l);
            if (!el) return;
            if (l !== current) haptic("light");
            current = l;
            setActive(l);
            window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset(), behavior: showBubble ? "auto" : "smooth" });
            if (showBubble) {
                bubble.textContent = l;
                bubble.classList.add("show");
                clearTimeout(bubbleTimer);
                bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 500);
            }
        };
        const letterAt = (y) => {
            const btns = [...bar.querySelectorAll("[data-az]")];
            const hit = btns.find((b) => { const r = b.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
            if (hit) return hit.dataset.az;
            const first = btns[0].getBoundingClientRect(), last = btns[btns.length - 1].getBoundingClientRect();
            return y < first.top ? btns[0].dataset.az : y > last.bottom ? btns[btns.length - 1].dataset.az : null;
        };
        let dragging = false;
        const onDown = (e) => { dragging = true; bar.classList.add("drag"); const l = letterAt(e.clientY); if (l) jump(l, true); e.preventDefault(); bar.setPointerCapture?.(e.pointerId); };
        const onMove = (e) => { if (!dragging) return; const l = letterAt(e.clientY); if (l && l !== current) jump(l, true); };
        const onUp = () => { dragging = false; bar.classList.remove("drag"); };
        bar.addEventListener("pointerdown", onDown);
        bar.addEventListener("pointermove", onMove);
        bar.addEventListener("pointerup", onUp);
        bar.addEventListener("pointercancel", onUp);

        // подсветка буквы текущей игры при прокрутке
        let raf = 0;
        const onScroll = () => {
            if (raf || dragging) return;
            raf = requestAnimationFrame(() => {
                raf = 0;
                let active = letters[0];
                for (const l of letters) {
                    if (firstByLetter.get(l).getBoundingClientRect().top - offset() <= 40) active = l;
                }
                if (active !== current) { current = active; setActive(active); }
            });
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();

        azCleanup = () => {
            window.removeEventListener("scroll", onScroll);
            bar.remove(); bubble.remove();
            document.body.classList.remove("has-az");
        };
    }

    function findLot(games, id) {
        for (const g of games) for (const s of g.subcategories) for (const l of s.lots) if (l.id === id) return l;
        return null;
    }
    function recount(games) {
        games.forEach((g) => {
            const ls = g.subcategories.flatMap((s) => s.lots);
            g.total = ls.length; g.active = ls.filter((l) => l.active).length;
        });
    }

    function addSubBlock() {
        return `
            <details class="add-sub">
                <summary>Не видите лоты, у которых все предложения выключены?</summary>
                <div class="note" style="margin:8px 0">Список строится по разделам, где у вас есть активные лоты. Чтобы показать раздел, где всё выключено, вставьте ссылку на него: например <code>funpay.com/lots/1234/</code> или просто номер.</div>
                <div style="display:flex;gap:8px"><label class="search" style="flex:1;margin:0">${icon("tag")}<input id="sub-id" placeholder="Ссылка или номер раздела"></label><button class="btn-sm primary" id="sub-add">Добавить</button></div>
            </details>`;
    }

    function bindLotsCommon(alive) {
        bindStockEntry();
        const setDemo = async (enabled, btn) => {
            btn.disabled = true;
            try {
                await api("/api/lots/demo", { method: "POST", body: { enabled } });
                lotsFilter = ""; lotsQuery = ""; collapsedGames.clear();
                toast(enabled ? "Демо-режим включён" : "Демо-режим выключен");
                renderLots(null, alive, true);
            } catch (e) { toast(e.message, "err"); btn.disabled = false; }
        };
        const don = $("demo-on");
        if (don) don.addEventListener("click", () => { haptic(); setDemo(true, don); });
        const doff = $("demo-off");
        if (doff) doff.addEventListener("click", () => { haptic(); setDemo(false, doff); });
        const rl = $("lots-reload");
        if (rl) rl.addEventListener("click", () => { haptic(); renderLots(null, alive, true); });
        const sc = $("lots-sched");
        if (sc) sc.addEventListener("click", () => { haptic(); push({ type: "schedule" }); });
        const sa = $("sub-add");
        if (sa) sa.addEventListener("click", async () => {
            const raw = $("sub-id").value.trim();
            const m = raw.match(/lots\/(\d+)/) || raw.match(/^(\d+)$/);
            if (!m) { toast("Вставьте ссылку вида funpay.com/lots/1234/", "err"); return; }
            sa.disabled = true;
            try { await api("/api/lots/subcategory", { method: "POST", body: { id: +m[1] } }); toast("Раздел добавлен"); renderLots(null, alive, true); }
            catch (e) { toast(e.message, "err"); sa.disabled = false; }
        });
    }

    function fmtCalcPrice(v) {
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0) return "";
        return String(Math.round(n * 100) / 100);
    }

    function renderBuyerMethods(methods) {
        if (!Array.isArray(methods) || !methods.length) return "";
        return methods.map((m) => `<div class="kv-row"><span class="k">${esc(m.name || "—")}</span><span class="v tnum">${money(m.price, m.currency)}</span></div>`).join("");
    }

    function bindPricePair({ sellerIn, buyerIn, statusEl, methodsWrap, methodsBox, subId, lotId, currency, initialSeller, initialBuyer, onSellerChange }) {
        let seq = 0;
        let timer = null;
        let pending = null;
        let inflight = null;
        let syncing = false;

        const setStatus = (html, isErr = false) => {
            if (!statusEl) return;
            statusEl.classList.toggle("err", !!isErr);
            statusEl.innerHTML = html;
        };
        const showRatio = (s, b, approx = false) => {
            const sv = Number(s), bv = Number(b);
            if (!(sv > 0) || !(bv > 0)) { setStatus(""); return; }
            const pct = Math.round(((bv / sv) - 1) * 1000) / 10;
            const sign = pct >= 0 ? "+" : "";
            const label = approx ? "≈ оценка без ответа FunPay" : "Комиссия FunPay учтена";
            setStatus(`<span>${label}</span><span class="price-calc-badge tnum">${approx ? "≈ " : ""}${sign}${pct}%</span>`);
        };
        showRatio(initialSeller, initialBuyer, false);

        const parseVal = (raw) => {
            const v = parseFloat(String(raw ?? "").replace(",", "."));
            return Number.isFinite(v) && v > 0 ? v : null;
        };

        const runCalc = (mode, val) => {
            const mySeq = ++seq;
            setStatus(`<span>Пересчитываю по FunPay…</span>`);
            const p = api("/api/lots/calc", {
                method: "POST",
                body: { subcategory_id: subId || null, lot_id: lotId || null, price: val, mode },
            }).then((res) => {
                if (mySeq !== seq || !document.body.contains(sellerIn)) return res;
                syncing = true;
                try {
                    if (mode === "seller") {
                        if (buyerIn) buyerIn.value = fmtCalcPrice(res.buyer_price);
                    } else {
                        sellerIn.value = fmtCalcPrice(res.seller_price);
                        if (onSellerChange) onSellerChange(res.seller_price);
                    }
                } finally {
                    syncing = false;
                }
                showRatio(res.seller_price, res.buyer_price, !!res.approx);
                if (methodsWrap && Array.isArray(res.methods) && res.methods.length) {
                    methodsWrap.innerHTML = renderBuyerMethods(res.methods);
                    if (methodsBox) methodsBox.hidden = false;
                }
                return res;
            }).catch((e) => {
                if (mySeq === seq && document.body.contains(sellerIn)) {
                    setStatus(`<span>${esc(e.message || "Не удалось пересчитать цену")}</span>`, true);
                }
                return null;
            }).finally(() => {
                if (inflight === p) inflight = null;
            });
            inflight = p;
            return p;
        };

        const schedule = (mode, raw) => {
            if (syncing) return;
            const v = parseVal(raw);
            if (mode === "seller" && onSellerChange) onSellerChange(v);
            if (timer) { clearTimeout(timer); timer = null; }
            if (v === null) { pending = null; setStatus(""); return; }
            pending = { mode, val: v };
            timer = setTimeout(() => {
                const cur = pending;
                pending = null; timer = null;
                if (cur) runCalc(cur.mode, cur.val);
            }, 260);
        };

        sellerIn.addEventListener("input", () => schedule("seller", sellerIn.value));
        if (buyerIn) buyerIn.addEventListener("input", () => schedule("buyer", buyerIn.value));

        return {
            flush: async () => {
                if (timer) { clearTimeout(timer); timer = null; }
                if (pending) {
                    const cur = pending;
                    pending = null;
                    await runCalc(cur.mode, cur.val);
                } else if (inflight) {
                    await inflight;
                }
            },
        };
    }

    /** Окно одного лота: точная цена из редактора, цены для покупателей, вкл/выкл. */
    async function openLotSheet(lot, onChange) {
        haptic();
        const sh = openSheet(`<div class="detail" id="lot-sheet">
            <div class="head"><div style="flex:1;min-width:0"><div class="title" style="font-size:17px;line-height:1.3">${esc(lot.title)}</div><div class="sub">${esc(lot.game)} · ${esc(lot.sub)}</div></div></div>
            ${sk(58)}${sk(120)}</div>`);
        let d;
        try { d = await api(`/api/lots/${lot.id}`); }
        catch (e) { sh.querySelector("#lot-sheet").insertAdjacentHTML("beforeend", errorBox(e)); return; }
        const box = sh.querySelector("#lot-sheet");
        if (d.server_time) lotsRaiseSkew = Date.now() / 1000 - d.server_time;
        const rv = computeRaiseView(d.next_raise ?? "", d.auto_raise !== false, d.active ? 1 : 0, Date.now() / 1000 - lotsRaiseSkew, true);
        const initBuyer = d.buyer_price ?? lot.price ?? "";
        const hasMethods = Array.isArray(d.buyer_prices) && d.buyer_prices.length > 0;
        box.innerHTML = `
            <div class="head"><div style="flex:1;min-width:0"><div class="title" style="font-size:17px;line-height:1.3">${esc(d.title || lot.title)}</div><div class="sub">${esc(d.game || lot.game)} · ${esc(d.subcategory || lot.sub)}</div></div></div>
            <div class="list" style="margin-bottom:10px">
                <div class="item no-icon"><div class="body"><div class="t">Лот активен</div><div class="s">Выключенный лот не виден покупателям</div></div>${sw('id="ls-active"', d.active)}</div>
                <div class="item no-icon">
                    <div class="body">
                        <div class="t">Поднятие лота</div>
                        <div class="s">Общий таймер игры «${esc(d.game || lot.game)}»${d.last_raise ? ` · был в ${esc(fmtClockTime(d.last_raise))}` : ""}</div>
                    </div>
                    <span class="raise-pill${rv.cls ? " " + rv.cls : ""}" id="ls-raise-pill" data-raise-sheet="1" data-raise-game="${esc(d.game_id ?? lot.gameId ?? "")}" data-raise-ts="${d.next_raise ?? ""}" data-raise-active="${d.active ? "1" : "0"}" data-raise-auto="${d.auto_raise !== false ? "1" : "0"}">${icon("up")}<span class="rp-txt tnum">${esc(rv.text)}</span></span>
                </div>
            </div>
            <div class="list">
                <div class="field">
                    <div class="price-pair">
                        <div class="price-pair-col">
                            <label for="ls-price">Для вас (получите), ${esc(d.currency)}</label>
                            <input type="number" inputmode="decimal" step="any" min="0" id="ls-price" value="${esc(d.price ?? "")}">
                        </div>
                        <div class="price-pair-col">
                            <label for="ls-buyer">Для покупателя (витрина), ${esc(d.currency)}</label>
                            <input type="number" inputmode="decimal" step="any" min="0" id="ls-buyer" value="${esc(initBuyer)}">
                        </div>
                    </div>
                    <div class="price-calc-meta" id="ls-calc-meta"></div>
                    <div id="ls-pwarn" class="price-guard" hidden></div>
                    <div class="price-save-row"><button class="btn" id="ls-save">${icon("check")}Сохранить цену</button></div>
                    <div class="hint">Меняйте любое поле — второе пересчитается автоматически. В FunPay сохраняется цена «для вас».</div>
                </div>
                <div class="field" id="ls-methods-box" ${hasMethods ? "" : "hidden"}>
                    <label>Покупатель заплатит</label>
                    <div id="ls-methods">${renderBuyerMethods(d.buyer_prices)}</div>
                    <div class="hint">Рассчитано калькулятором FunPay по текущему разделу.</div>
                </div>
            </div>
            <div style="margin-top:14px">
                <button class="btn secondary" id="ls-open">${icon("external")}Открыть лот на FunPay</button>
                <button class="btn secondary" id="ls-edit">${icon("pencil")}Полный редактор на FunPay</button>
                <button class="btn secondary" id="ls-copy">${icon("layers")}Сделать копию лота</button>
                <button class="btn danger" id="ls-del" style="margin-top:8px">${icon("trash")}<span>Удалить лот</span></button>
            </div>`;
        const act = box.querySelector("#ls-active");
        act.addEventListener("change", async () => {
            act.disabled = true;
            try {
                const r = await api(`/api/lots/${lot.id}`, { method: "POST", body: { active: act.checked } });
                act.checked = r.active; onChange({ id: lot.id, active: r.active });
                const sp = box.querySelector("#ls-raise-pill");
                if (sp) { sp.dataset.raiseActive = r.active ? "1" : "0"; tickRaisePills(false); }
                toast(r.active ? "Лот включён" : "Лот выключен");
            } catch (e) { act.checked = !act.checked; toast(e.message, "err"); }
            finally { act.disabled = false; }
        });
        const priceIn = box.querySelector("#ls-price");
        const pWarn = box.querySelector("#ls-pwarn");
        const syncPriceWarn = (val) => {
            if (!pWarn) return;
            const v = val != null ? Number(val) : parseFloat(String(priceIn.value).replace(",", "."));
            const an = priceAnomaly(d.price, v, d.currency);
            if (an) { pWarn.hidden = false; pWarn.className = `price-guard ${an.level}`; pWarn.innerHTML = `${icon("alert")}<span>${esc(an.short)}</span>`; }
            else { pWarn.hidden = true; pWarn.innerHTML = ""; }
        };
        const pair = bindPricePair({
            sellerIn: priceIn,
            buyerIn: box.querySelector("#ls-buyer"),
            statusEl: box.querySelector("#ls-calc-meta"),
            methodsWrap: box.querySelector("#ls-methods"),
            methodsBox: box.querySelector("#ls-methods-box"),
            subId: d.subcategory_id || lot.subId || null,
            lotId: lot.id,
            currency: d.currency,
            initialSeller: d.price,
            initialBuyer: initBuyer,
            onSellerChange: syncPriceWarn,
        });
        box.querySelector("#ls-save").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
                await pair.flush();
                const price = parseFloat(String(priceIn.value).replace(",", "."));
                if (!(price > 0)) { toast("Укажите цену больше нуля", "err"); return; }
                const an = priceAnomaly(d.price, price, d.currency);
                if (an && !(await confirmDialog(an.confirm))) return;
                const r = await api(`/api/lots/${lot.id}`, { method: "POST", body: { price } });
                notify("success"); toast(`Цена сохранена: ${money(r.price, d.currency)}`);
                onChange({ id: lot.id, price: r.price });
                closeSheet();
            } catch (err) { toast(err.message, "err"); notify("error"); }
            finally { btn.disabled = false; }
        });
        box.querySelector("#ls-open").addEventListener("click", () => openLink(lot.link));
        box.querySelector("#ls-edit").addEventListener("click", () => openLink(lot.edit_link));
        box.querySelector("#ls-del").addEventListener("click", async (e) => {
            const btn = e.currentTarget;
            if (!(await confirmDialog(`Удалить лот «${(d.title || lot.title).slice(0, 80)}» с FunPay навсегда? Вернуть его будет нельзя.`))) return;
            btn.disabled = true;
            btn.querySelector("span").textContent = "Удаляю…";
            try {
                await api(`/api/lots/${lot.id}/delete`, { method: "POST" });
                notify("success"); toast("Лот удалён");
                closeSheet();
                onChange({ id: lot.id, deleted: true });
            } catch (err) {
                toast(err.message, "err"); notify("error");
                btn.disabled = false; btn.querySelector("span").textContent = "Удалить лот";
            }
        });
        box.querySelector("#ls-copy").addEventListener("click", () => {
            closeSheet(true);
            copyLotSheet(lot, () => { lotsData = null; if (currentTab === "lots" && !stack.length) render(true); });
        });
    }

    /** Массовое изменение цен / включение лотов в игре или во всех играх. */
    function openBulk(scope, onDone) {
        haptic();
        const st = { kind: "percent", value: "", round: "2", onlyActive: false, priceMode: "seller" };
        const KINDS = [["percent", "На %"], ["add", "На сумму"], ["set", "Точная цена"], ["state", "Вкл / выкл"]];
        const cur = (scope.lots[0] && scope.lots[0].currency) || "₽";
        const sh = openSheet(`<div class="detail" id="bulk">
            <div class="head">
                <div class="ic tint-brand" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon("coins")}</div>
                <div style="flex:1;min-width:0"><div class="title">Массовое изменение</div><div class="sub">${esc(scope.title)} · ${scope.lots.length} ${plural(scope.lots.length, "лот", "лота", "лотов")}</div></div>
            </div>
            <div class="segmented" id="b-kind" style="margin-bottom:12px">${KINDS.map(([k, l]) => `<button data-k="${k}" class="${k === st.kind ? "active" : ""}">${l}</button>`).join("")}</div>
            <div class="list" id="b-form"></div>
            <div class="list" style="margin-top:10px"><div class="item no-icon"><div class="body"><div class="t">Только активные лоты</div><div class="s">Не трогать выключенные</div></div>${sw('id="b-only"', false)}</div></div>
            ${sectionHead("Предпросмотр", `<span class="cap" style="color:var(--muted);font-size:12.5px" id="b-count"></span>`)}
            <div class="list" id="b-preview"></div>
            <div class="note" id="b-note">Цены считаются от вашей цены в редакторе лота (без комиссии FunPay). Знак ≈ — оценка, точное значение посчитается при применении.</div>
            <div style="margin-top:14px"><button class="btn" id="b-apply">${icon("check")}<span>Применить</span></button></div>
        </div>`);

        const targets = () => scope.lots.filter((l) => !st.onlyActive || l.active);
        const calc = (p) => {
            const v = parseFloat(String(st.value).replace(",", "."));
            if (isNaN(v)) return null;
            let n = st.kind === "set" ? v : st.kind === "percent" ? p * (1 + v / 100) : p + v;
            if (st.round === "int") n = Math.max(1, Math.round(n));
            else if (st.round === "9") { const c = Math.max(1, Math.ceil(n)); n = c >= 10 ? c - (c % 10) + 9 : c; }
            else n = Math.round(n * 100) / 100;
            return n;
        };
        const renderForm = () => {
            const f = sh.querySelector("#b-form");
            const noteEl = sh.querySelector("#b-note");
            if (st.kind === "state") {
                if (noteEl) noteEl.textContent = "Изменение применяется по очереди с небольшой паузой для FunPay.";
                f.innerHTML = `<div class="field"><div class="segmented" id="b-state">
                    <button data-v="activate" class="${st.value === "activate" ? "active" : ""}">Включить все</button>
                    <button data-v="deactivate" class="${st.value === "deactivate" ? "active" : ""}">Выключить все</button></div></div>`;
                f.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => { st.value = b.dataset.v; renderForm(); renderPreview(); }));
                return;
            }
            const isBuyer = st.priceMode === "buyer";
            if (noteEl) {
                noteEl.textContent = isBuyer
                    ? "Цены задаются для витрины (что увидит покупатель). При применении бот автоматически вычтет комиссию FunPay для каждого раздела."
                    : "Цены считаются от вашей цены в редакторе лота (без комиссии FunPay). Знак ≈ — оценка, точное значение посчитается при применении.";
            }
            const label = st.kind === "percent" ? "Изменить на, %" : st.kind === "add" ? `Изменить на, ${cur}` : (isBuyer ? `Цена для покупателя, ${cur}` : `Новая цена, ${cur}`);
            const hint = st.kind === "percent" ? "10 — поднять на 10%, −10 — снизить на 10%." : st.kind === "add" ? "50 — прибавить 50, −50 — убавить 50." : (isBuyer ? "Все выбранные лоты получат эту цену на витрине." : "Все выбранные лоты получат одну цену.");
            f.innerHTML = `<div class="field"><label>Какую цену задаём</label><div class="segmented" id="b-pmode">
                    <button data-pm="seller" class="${!isBuyer ? "active" : ""}">Для вас (получите)</button>
                    <button data-pm="buyer" class="${isBuyer ? "active" : ""}">Для покупателя (витрина)</button></div></div>
                <div class="field"><label for="b-val">${label}</label>
                <input type="number" inputmode="decimal" step="any" id="b-val" value="${esc(st.value)}" placeholder="${st.kind === "set" ? "Например, 199" : "Например, 10"}"><div class="hint">${hint}</div></div>
                <div class="field"><label>Округление</label><div class="segmented" id="b-round">
                    <button data-r="2" class="${st.round === "2" ? "active" : ""}">До копеек</button>
                    <button data-r="int" class="${st.round === "int" ? "active" : ""}">До целых</button>
                    <button data-r="9" class="${st.round === "9" ? "active" : ""}">…9</button></div></div>`;
            f.querySelectorAll("[data-pm]").forEach((b) => b.addEventListener("click", () => {
                st.priceMode = b.dataset.pm; renderForm(); renderPreview(); haptic("light");
            }));
            const vi = f.querySelector("#b-val");
            vi.addEventListener("input", () => { st.value = vi.value; renderPreview(); });
            f.querySelectorAll("[data-r]").forEach((b) => b.addEventListener("click", () => { st.round = b.dataset.r; renderForm(); renderPreview(); }));
        };
        const renderPreview = () => {
            const t = targets();
            const pv = sh.querySelector("#b-preview");
            sh.querySelector("#b-count").textContent = `${t.length} ${plural(t.length, "лот", "лота", "лотов")}`;
            const applyBtn = sh.querySelector("#b-apply");
            let ready = t.length > 0;
            const isBuyer = st.priceMode === "buyer";
            const rows = t.slice(0, 6).map((l) => {
                let right;
                if (st.kind === "state") {
                    if (!st.value) ready = false;
                    right = st.value ? `<span class="badge ${st.value === "activate" ? "closed" : "muted"}">${st.value === "activate" ? "включится" : "выключится"}</span>` : "";
                } else {
                    const base = isBuyer ? l.price : l.my_price;
                    const exact = isBuyer || st.kind === "set" || l.my_price_exact;
                    const v = parseFloat(String(st.value).replace(",", "."));
                    const n = st.kind === "set" ? calc(0) : (base != null ? calc(base) : null);
                    if (isNaN(v) || (n !== null && !(n > 0))) ready = false;
                    const old = base != null ? `<span class="tnum" style="color:var(--muted);text-decoration:line-through;font-size:13px">${num(base)}</span>` : "";
                    const coef = l.coef || (l.my_price > 0 && l.price > 0 ? l.price / l.my_price : null);
                    const youHint = isBuyer && n > 0 && coef ? `<span class="bulk-you-sub">вам ≈ ${money(n / coef, l.currency)}</span>` : "";
                    if (isNaN(v)) right = base != null ? `<span class="price tnum">${money(base, l.currency)}</span>` : `<span class="s" style="color:var(--muted)">цена уточняется…</span>`;
                    else if (n === null) right = `<span class="price tnum">${st.kind === "percent" ? `${v > 0 ? "+" : ""}${num(v)}%` : `${v > 0 ? "+" : ""}${money(v, l.currency)}`}</span>`;
                    else right = `<div style="display:flex;flex-direction:column;align-items:flex-end"><div style="display:flex;align-items:center;gap:6px">${old}<span class="price tnum" style="color:${n > 0 ? "var(--text)" : "var(--red)"}">${exact ? "" : "≈ "}${money(n, l.currency)}</span></div>${youHint}</div>`;
                }
                return `<div class="item no-icon"><div class="body"><div class="t"><span class="txt">${esc(l.title)}</span></div><div class="s">${esc(l.game)}</div></div><div class="right">${right}</div></div>`;
            }).join("");
            pv.innerHTML = rows + (t.length > 6 ? `<div class="item no-icon"><div class="body s" style="color:var(--muted)">…и ещё ${t.length - 6}</div></div>` : "") ||
                `<div class="item no-icon"><div class="body s">Нет подходящих лотов</div></div>`;
            applyBtn.disabled = !ready;
            applyBtn.style.opacity = ready ? 1 : .5;
            applyBtn.querySelector("span").textContent = `Применить к ${t.length} ${plural(t.length, "лоту", "лотам", "лотам")}`;
        };

        sh.querySelectorAll("#b-kind [data-k]").forEach((b) => b.addEventListener("click", () => {
            st.kind = b.dataset.k; st.value = "";
            sh.querySelectorAll("#b-kind [data-k]").forEach((x) => x.classList.toggle("active", x === b));
            renderForm(); renderPreview(); haptic("light");
        }));
        sh.querySelector("#b-only").addEventListener("change", (e) => { st.onlyActive = e.target.checked; renderPreview(); });
        renderForm(); renderPreview();

        // Уточняем «вашу» цену: по одному лоту из каждого раздела (дальше сервер оценит остальные по коэффициенту комиссии)
        (async () => {
            const bySub = new Map();
            scope.lots.forEach((l) => { if (l.my_price == null && !bySub.has(l.subId)) bySub.set(l.subId, l.id); });
            const ids = [...bySub.values()].slice(0, 8);
            if (!ids.length) return;
            for (const id of ids) {
                if (!document.body.contains(sh)) return;
                try { await api(`/api/lots/${id}`); } catch (e) {}
            }
            try {
                const fresh = await api("/api/lots");
                const map = new Map(allLots(fresh.games).map((l) => [l.id, l]));
                scope.lots.forEach((l) => { const f = map.get(l.id); if (f) { l.my_price = f.my_price; l.my_price_exact = f.my_price_exact; l.coef = f.coef; } });
                if (document.body.contains(sh) && sh.querySelector("#b-preview")) renderPreview();
            } catch (e) {}
        })();

        sh.querySelector("#b-apply").addEventListener("click", async () => {
            const t = targets();
            let guardWarn = "";
            if (st.kind !== "state") {
                let dropCnt = 0, spikeCnt = 0, worst = null;
                for (const l of t) {
                    const base = st.priceMode === "buyer" ? l.price : (l.my_price ?? l.price);
                    const n = st.kind === "set" ? calc(0) : (base != null ? calc(base) : null);
                    const an = priceAnomaly(base, n, l.currency || cur);
                    if (an) {
                        if (an.level === "danger") { dropCnt++; if (!worst) worst = `${l.title.slice(0, 36)}: ${money(base, l.currency || cur)} → ${money(n, l.currency || cur)}`; }
                        else spikeCnt++;
                    }
                }
                if (dropCnt) guardWarn = `\n\n⚠️ СТОРОЖ ЦЕН: у ${dropCnt} ${plural(dropCnt, "лота", "лотов", "лотов")} цена падает больше чем на 45% (например, ${worst}). Проверьте, нет ли опечатки!`;
                else if (spikeCnt) guardWarn = `\n\n⚠️ СТОРОЖ ЦЕН: у ${spikeCnt} ${plural(spikeCnt, "лота", "лотов", "лотов")} цена вырастает более чем в 5 раз!`;
            }
            const what = st.kind === "state" ? (st.value === "activate" ? "Включить" : "Выключить") + ` ${t.length} ${plural(t.length, "лот", "лота", "лотов")}?`
                : `Изменить цену у ${t.length} ${plural(t.length, "лота", "лотов", "лотов")}? Это займёт около ${Math.max(1, Math.round(t.length * 2.5 / 60))} мин.${guardWarn}`;
            if (!(await confirmDialog(what))) return;
            const op = st.kind === "state" ? { kind: st.value } : { kind: st.kind, value: st.value, round: st.round, price_mode: st.priceMode };
            let job;
            try { job = (await api("/api/lots/bulk", { method: "POST", body: { ids: t.map((l) => l.id), op } })).job; }
            catch (e) { toast(e.message, "err"); notify("error"); return; }
            runBulkProgress(sh, job, scope, onDone);
        });
    }

    async function runBulkProgress(sh, jobId, scope, onDone, deleting = false) {
        const box = sh.querySelector("#bulk");
        const titleOf = (id) => (scope.lots.find((l) => l.id === id) || {}).title || `Лот ${id}`;
        box.innerHTML = `
            <div class="head"><div class="ic tint-brand" style="width:42px;height:42px;border-radius:13px;display:grid;place-items:center">${icon(deleting ? "trash" : "refresh")}</div>
                <div style="flex:1"><div class="title" id="p-title">${deleting ? "Удаляю лоты…" : "Применяю изменения…"}</div><div class="sub" id="p-sub">Не закрывайте Cardinal. Окно можно закрыть — работа продолжится.</div></div></div>
            <div class="share"><div class="top"><span id="p-cnt">0 из ?</span><b id="p-pct">0%</b></div><div class="track"><i id="p-bar" style="width:0%"></i></div></div>
            <div class="list" id="p-res" style="margin-top:14px"></div>
            <div style="margin-top:14px"><button class="btn secondary" id="p-close">Закрыть</button></div>`;
        box.querySelector("#p-close").addEventListener("click", () => closeSheet());
        while (true) {
            let j;
            try { j = await api(`/api/lots/jobs/${jobId}`); } catch (e) { await new Promise((r) => setTimeout(r, 2000)); continue; }
            const pct = Math.round(j.done / j.total * 100);
            const cnt = box.querySelector("#p-cnt");
            if (!cnt) return;  // окно закрыли
            cnt.textContent = `${j.done} из ${j.total}`;
            box.querySelector("#p-pct").textContent = `${pct}%`;
            box.querySelector("#p-bar").style.width = `${pct}%`;
            const failed = j.results.filter((r) => !r.ok);
            box.querySelector("#p-res").innerHTML = failed.map((r) =>
                `<div class="item no-icon"><div class="body"><div class="t"><span class="txt">${esc(titleOf(r.id))}</span></div><div class="s" style="color:var(--red)">${esc(r.error)}</div></div></div>`).join("");
            if (j.status === "finished") {
                box.querySelector("#p-title").textContent = j.failed ? `Готово, с ошибками: ${j.failed}` : "Готово";
                box.querySelector("#p-sub").textContent = `${deleting ? "Удалено" : "Успешно изменено"}: ${j.ok} из ${j.total}`;
                notify(j.failed ? "warning" : "success");
                onDone && onDone();
                return;
            }
            await new Promise((r) => setTimeout(r, 1200));
        }
    }

    // ---------- Чёрный список ----------
    function confirmDialog(text) {
        const msg = String(text ?? "");
        return new Promise((resolve) => {
            // У tg.showConfirm жёсткий лимит 256 символов — при превышении Telegram молча кидает ошибку.
            if (inTelegram && tg.showConfirm && tg.isVersionAtLeast && tg.isVersionAtLeast("6.2") && msg.length <= 250) {
                try { tg.showConfirm(msg, (ok) => resolve(!!ok)); return; } catch (e) {}
            }
            if (!inTelegram && msg.length <= 250) { resolve(window.confirm(msg)); return; }
            let done = false;
            const finish = (v) => { if (done) return; done = true; closeSheet(); resolve(v); };
            const sh = openSheet(`<div class="detail">
                <div class="head"><div class="title">Подтверждение</div></div>
                <div class="rv-quote" style="margin-bottom:14px">${esc(msg)}</div>
                <div style="display:flex;gap:8px">
                    <button type="button" class="btn secondary" id="cf-no" style="margin:0">Отмена</button>
                    <button type="button" class="btn" id="cf-yes" style="margin:0">${icon("check")}Подтвердить</button>
                </div>
            </div>`);
            sh.querySelector("#cf-no").addEventListener("click", () => finish(false));
            sh.querySelector("#cf-yes").addEventListener("click", () => finish(true));
            const bd = document.querySelector(".sheet-backdrop");
            if (bd) bd.addEventListener("click", () => finish(false), { once: true });
        });
    }

    async function blacklistChange(action, nickname) {
        const r = await api(`/api/blacklist/${action}`, { method: "POST", body: { nickname } });
        notify("success");
        toast(action === "add" ? `${nickname} добавлен в чёрный список` : `${nickname} убран из чёрного списка`);
        return r.users;
    }

    async function renderBlacklist(_, alive) {
        paint(pageHead("Чёрный список") + sk(120) + sk(58 * 4));
        let d, s;
        try { [d, s] = await Promise.all([api("/api/blacklist"), api("/api/settings")]); }
        catch (e) { if (alive()) paint(pageHead("Чёрный список") + errorBox(e)); return; }
        if (!alive()) return;

        let users = d.users;
        let query = "";
        const BL_PS = [25, 50, 100];
        let blPage = 1, blPs = lsPageSize("cp_ps_bl", BL_PS, 25);
        const rules = (s.groups.find((g) => g.items[0] && g.items[0].section === "BlockList") || { items: [] }).items;
        const activeRules = rules.filter((r) => r.value);

        const addBlock = `
            <div class="list">
                <div class="field">
                    <label for="bl-nick">Добавить покупателя</label>
                    <div style="display:flex;gap:8px">
                        <input type="text" id="bl-nick" placeholder="Ник на FunPay" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex:1">
                        <button class="btn-sm primary" id="bl-add" style="padding:0 16px">Добавить</button>
                    </div>
                    <div class="hint">Ник пишется точно как на FunPay, с учётом регистра.</div>
                </div>
            </div>`;
        const rulesBlock = `
            ${sectionHead("Что происходит с ними")}
            <div class="list">
                ${activeRules.length ? activeRules.map((r) => `<div class="item"><div class="ic tint-red">${icon((SETTING_ICONS[r.option] || ["ban"])[0])}</div><div class="body"><div class="t">${esc(r.label)}</div></div></div>`).join("")
                    : `<div class="item"><div class="ic tint-amber">${icon("alert")}</div><div class="body"><div class="t">Ни одно ограничение не включено</div><div class="s">Список ни на что не влияет, пока не включите ограничения в Настройках</div></div></div>`}
                <button class="item clickable" id="bl-rules"><div class="ic tint-gray">${icon("sliders")}</div><div class="body"><div class="t">Изменить ограничения</div></div><div class="chev">${icon("chevron")}</div></button>
            </div>`;
        const head = pageHead("Чёрный список", "Ограничения для проблемных покупателей");
        paint(isDesktop()
            ? `${head}<div class="two-col"><div>${addBlock}${rulesBlock}</div><div><div id="bl-list"></div></div></div>`
            : `${head}${addBlock}${sectionHead("В списке")}<div id="bl-list"></div>${rulesBlock}`);

        const listEl = $("bl-list");
        const draw = () => {
            const q = query.trim().toLowerCase();
            const items = users.filter((u) => !q || u.toLowerCase().includes(q));
            const head = isDesktop() ? `<div class="section-head" style="margin-top:0"><h3>В списке · ${users.length}</h3></div>` : "";
            const search = users.length > 8 ? `<label class="search">${icon("search")}<input id="bl-q" type="search" placeholder="Найти в списке" value="${esc(query)}"></label>` : "";
            if (!users.length) {
                listEl.innerHTML = head + emptyBox("users", "Список пуст", "Добавьте ник выше или нажмите «В чёрный список» в карточке заказа");
                return;
            }
            const pg = paginate(items, blPage, blPs); blPage = pg.page;
            listEl.innerHTML = head + search + (items.length ? `<div class="list">${pg.slice.map((u) => `
                <div class="item">
                    ${buyerAvatar(u)}
                    <div class="body"><div class="t"><span class="txt">${esc(u)}</span></div></div>
                    <button class="btn-sm" data-unban="${esc(u)}">Убрать</button>
                </div>`).join("")}</div>${pagerHtml("bl", pg, blPs, BL_PS)}` : emptyBox("search", "Не найдено", "Попробуйте другой ник"));
            const qi = $("bl-q");
            if (qi) qi.addEventListener("input", (e) => { query = e.target.value; blPage = 1; const pos = e.target.selectionStart; draw(); const n = $("bl-q"); n.focus(); n.setSelectionRange(pos, pos); });
            bindPager(listEl, "bl", (p) => { blPage = p; draw(); }, (s) => { blPs = s; blPage = 1; lsSet("cp_ps_bl", String(s)); draw(); }, listEl);
            listEl.querySelectorAll("[data-unban]").forEach((b) => b.addEventListener("click", async () => {
                const nick = b.dataset.unban;
                if (!(await confirmDialog(`Убрать ${nick} из чёрного списка?`))) return;
                b.disabled = true;
                try { users = await blacklistChange("remove", nick); draw(); }
                catch (e) { toast(e.message, "err"); b.disabled = false; }
            }));
        };
        draw();

        const add = async () => {
            const inp = $("bl-nick");
            const nick = inp.value.trim();
            if (!nick) { inp.focus(); return; }
            $("bl-add").disabled = true;
            try { users = await blacklistChange("add", nick); inp.value = ""; draw(); }
            catch (e) { toast(e.message, "err"); notify("error"); }
            finally { $("bl-add").disabled = false; }
        };
        $("bl-add").addEventListener("click", add);
        $("bl-nick").addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
        $("bl-rules").addEventListener("click", () => { haptic(); back(); });
    }

    // ---------- вход из браузера ----------
    function showLogin() {
        booted = false;
        $("sidebar").innerHTML = ""; $("topbar").innerHTML = ""; $("tabbar").innerHTML = "";
        root.dataset.layout = "mobile";
        paint(`
            <div class="login"><div class="box">
                <div class="logo">${LOGO}</div>
                <h1>Cardinal<span style="color:var(--brand)">+</span></h1>
                <p>Панель управления FunPay Cardinal. Войдите через Telegram-бота — пароль не нужен.</p>
                <div class="list steps">
                    <div class="item"><div class="step-n">1</div><div class="body"><div class="t">Откройте своего бота Cardinal</div></div></div>
                    <div class="item"><div class="step-n">2</div><div class="body"><div class="t">Отправьте команду <code>/web</code></div></div></div>
                    <div class="item"><div class="step-n">3</div><div class="body"><div class="t">Нажмите «Открыть в браузере»</div><div class="s">Ссылка одноразовая и действует 5 минут</div></div></div>
                </div>
            </div></div>`);
    }

    // ---------- старт ----------
    async function boot() {
        if (!inTelegram && !initData()) {
            try { await api("/api/me"); }
            catch (e) { showLogin(); return; }
        }
        root.dataset.layout = layoutFor(getMode());
        booted = true;
        buildShell();
        render();
        loadChats().catch(() => {});
    }
    boot();
})();
