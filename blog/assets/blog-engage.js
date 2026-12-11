(() => {
    "use strict";

    const PRODUCTION_API = "https://swording-k-github-io.vercel.app/api/blog-engage";
    const ALLOWED_TAGS = ["有启发", "路过打招呼", "想交流合作"];
    const MAX_LOCAL_CLAPS = 10;
    const MAX_NAME_LEN = 24;
    const MAX_TEXT_LEN = 280;
    const MIN_QUOTE_LEN = 8;
    const MAX_QUOTE_LEN = 120;
    const CLAP_DEBOUNCE_MS = 500;
    const FETCH_TIMEOUT_MS = 6500;

    // D Major Pentatonic ascending scale (echoing main site sword-audio.js)
    const PENTATONIC = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1760.0, 1975.53];

    const STORAGE_CLAP_PREFIX = "killian_blog_claps_v1:";
    const STORAGE_COMMENTS_PREFIX = "killian_blog_local_comments_v1:";
    const STORAGE_FINISH_PREFIX = "killian_blog_finish_v1:";
    const STORAGE_SOUND_KEY = "killian_blog_sound_v1";

    const reducedMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

    function isReducedMotion() {
        return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    }

    function resolveApiUrl() {
        if (typeof window.__BLOG_ENGAGE_API__ === "string") {
            return window.__BLOG_ENGAGE_API__ || null;
        }
        const loc = window.location;
        if (!loc || loc.protocol === "file:") return null;
        const host = loc.hostname;
        if (host === "killian.com.cn" || host === "www.killian.com.cn" || host === "swording-k.github.io") {
            return PRODUCTION_API;
        }
        if (host === "swording-k-github-io.vercel.app" || host === "baojian-personalweb.vercel.app") {
            return "/api/blog-engage";
        }
        if ((host === "localhost" || host === "127.0.0.1") && loc.port === "3000") {
            return "/api/blog-engage";
        }
        return null;
    }

    function readStorage(key, fallback) {
        try {
            const raw = window.localStorage.getItem(key);
            return raw === null ? fallback : raw;
        } catch {
            return fallback;
        }
    }

    function writeStorage(key, val) {
        try {
            window.localStorage.setItem(key, val);
        } catch {
            // Ignore private mode / quota errors
        }
    }

    function readJsonStorage(key, fallback) {
        const raw = readStorage(key, null);
        if (!raw) return fallback;
        try {
            const parsed = JSON.parse(raw);
            return parsed ?? fallback;
        } catch {
            return fallback;
        }
    }

    function createEl(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }

    function createSvgIcon(paths, viewBox = "0 0 24 24", size = 16) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("viewBox", viewBox);
        svg.setAttribute("width", String(size));
        svg.setAttribute("height", String(size));
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.75");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        for (const d of paths) {
            const p = document.createElementNS(ns, "path");
            p.setAttribute("d", d);
            svg.appendChild(p);
        }
        return svg;
    }

    function formatTime(ts) {
        const num = Number(ts);
        if (!Number.isFinite(num) || num <= 0) return "";
        const diff = Date.now() - num;
        if (diff < 60 * 1000) return "刚刚";
        if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
        if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
        const d = new Date(num);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    async function fetchJson(url, options = {}) {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = controller ? window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
        try {
            const resp = await fetch(url, {
                ...options,
                signal: controller ? controller.signal : undefined,
            });
            let data = null;
            try {
                data = await resp.json();
            } catch {
                data = null;
            }
            return { ok: resp.ok, status: resp.status, data };
        } catch {
            return { ok: false, status: 0, data: null };
        } finally {
            if (timer !== null) window.clearTimeout(timer);
        }
    }

    // ---- Subtle Pentatonic Sound Synth (Web Audio API, zero external assets) ----
    let audioCtx = null;
    function isSoundMuted() {
        return readStorage(STORAGE_SOUND_KEY, "on") === "muted";
    }
    function setSoundMuted(muted) {
        writeStorage(STORAGE_SOUND_KEY, muted ? "muted" : "on");
    }
    function playPentatonicChime(stepIndex) {
        if (isSoundMuted() || isReducedMotion()) return;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        try {
            if (!audioCtx) audioCtx = new AudioCtor();
            if (audioCtx.state === "suspended") {
                audioCtx.resume().catch(() => {});
            }
            if (audioCtx.state !== "running") return;

            const freq = PENTATONIC[Math.max(0, Math.min(PENTATONIC.length - 1, stepIndex))];
            const now = audioCtx.currentTime;
            const duration = 0.24;

            const master = audioCtx.createGain();
            master.gain.setValueAtTime(0.0001, now);
            master.gain.exponentialRampToValueAtTime(0.026, now + 0.008);
            master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            master.connect(audioCtx.destination);

            const osc1 = audioCtx.createOscillator();
            osc1.type = "sine";
            osc1.frequency.setValueAtTime(freq, now);
            osc1.connect(master);

            const osc2 = audioCtx.createOscillator();
            const g2 = audioCtx.createGain();
            osc2.type = "triangle";
            osc2.frequency.setValueAtTime(freq * 2.756, now);
            g2.gain.setValueAtTime(0.11, now);
            g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.58);
            osc2.connect(g2);
            g2.connect(master);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + duration + 0.03);
            osc2.stop(now + duration + 0.03);
        } catch {
            // Silent fallback when Web Audio is unavailable or blocked
        }
    }

    // ---- Reading Progress Bar ----
    function initReadingProgress(articleBody) {
        let barWrap = document.querySelector(".blog-progress");
        let barFill = barWrap ? barWrap.querySelector(".blog-progress-fill") : null;
        if (!barWrap) {
            barWrap = createEl("div", "blog-progress");
            barWrap.setAttribute("aria-hidden", "true");
            barFill = createEl("span", "blog-progress-fill");
            barWrap.appendChild(barFill);
            document.body.prepend(barWrap);
        }

        let rafId = 0;
        function update() {
            rafId = 0;
            if (!articleBody || !barFill) return;
            const rect = articleBody.getBoundingClientRect();
            const scrollTop = window.scrollY || window.pageYOffset || 0;
            const start = Math.max(0, rect.top + scrollTop - 120);
            const end = Math.max(start + 1, rect.bottom + scrollTop - window.innerHeight * 0.72);
            const progress = Math.max(0, Math.min(1, (scrollTop - start) / (end - start)));
            barFill.style.transform = `scaleX(${progress.toFixed(4)})`;
            barWrap.classList.toggle("is-active", progress > 0.004);
        }

        function onScroll() {
            if (!rafId) rafId = window.requestAnimationFrame(update);
        }

        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll, { passive: true });
        update();
    }

    // ---- Quote Card Extraction & Canvas Renderer ----
    function extractCandidateQuotes(articleBody) {
        if (!articleBody) return [];
        const nodes = articleBody.querySelectorAll("p, .notion-text, blockquote");
        const candidates = [];
        const seen = new Set();

        for (const node of nodes) {
            const raw = (node.textContent || "").replace(/\s+/g, " ").trim();
            if (!raw || raw.length < MIN_QUOTE_LEN) continue;
            // Split into crisp sentences if paragraph is long
            const pieces = raw.length <= MAX_QUOTE_LEN
                ? [raw]
                : raw.split(/(?<=[。！？!?])/).map((s) => s.trim()).filter(Boolean);

            for (const piece of pieces) {
                const len = Array.from(piece).length;
                if (len >= 16 && len <= 96 && !seen.has(piece) && !/^https?:\/\//i.test(piece)) {
                    seen.add(piece);
                    candidates.push(piece);
                }
            }
        }

        if (!candidates.length) {
            for (const node of nodes) {
                const raw = (node.textContent || "").replace(/\s+/g, " ").trim();
                const chars = Array.from(raw);
                if (chars.length >= MIN_QUOTE_LEN) {
                    const clipped = chars.length > MAX_QUOTE_LEN
                        ? chars.slice(0, MAX_QUOTE_LEN - 1).join("") + "…"
                        : raw;
                    candidates.push(clipped);
                    if (candidates.length >= 3) break;
                }
            }
        }

        return candidates.slice(0, 8);
    }

    const NO_LINE_START = new Set(["，", "。", "！", "？", "；", "：", "、", "》", "」", "』", "】", "）", ")", ",", ".", "!", "?", ";", ":", "…"]);

    function wrapCanvasText(ctx, text, maxWidth) {
        const paragraphs = String(text || "").split(/\r?\n/);
        const lines = [];

        for (const para of paragraphs) {
            const clean = para.trim();
            if (!clean) continue;
            const tokens = clean.match(/[A-Za-z0-9._:/-]+|\s+|./gu) || [];
            let current = "";

            for (const token of tokens) {
                if (/^\s+$/.test(token)) {
                    if (!current) continue;
                    const candidate = current + " ";
                    if (ctx.measureText(candidate).width <= maxWidth) {
                        current = candidate;
                    }
                    continue;
                }

                const candidate = current + token;
                if (ctx.measureText(candidate).width <= maxWidth) {
                    current = candidate;
                    continue;
                }

                // Avoid leading punctuation on a new line
                if (current && NO_LINE_START.has(token)) {
                    current = candidate;
                    continue;
                }

                if (current) {
                    lines.push(current.trimEnd());
                    current = "";
                }

                if (ctx.measureText(token).width <= maxWidth) {
                    current = token;
                } else {
                    // Break very long ASCII tokens safely
                    for (const ch of Array.from(token)) {
                        if (current && ctx.measureText(current + ch).width > maxWidth) {
                            lines.push(current);
                            current = ch;
                        } else {
                            current += ch;
                        }
                    }
                }
            }

            if (current) lines.push(current.trimEnd());
        }

        return lines;
    }

    function renderQuoteCanvas(canvas, { quote, title }) {
        const dpr = Math.min(2, window.devicePixelRatio || 2);
        const width = 720;
        const padX = 76;
        const innerW = width - padX * 2;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const serifFont = 'Georgia, "Songti SC", "STSong", "Noto Serif SC", serif';
        const sansFont = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

        // Measure quote lines
        const quoteLen = Array.from(quote).length;
        const quoteFontSize = quoteLen > 76 ? 27 : quoteLen > 44 ? 30 : 34;
        const quoteLineHeight = Math.round(quoteFontSize * 1.68);
        ctx.font = `500 ${quoteFontSize}px ${serifFont}`;
        const quoteLines = wrapCanvasText(ctx, quote, innerW);

        // Measure title lines
        ctx.font = `600 18px ${sansFont}`;
        const titleLines = wrapCanvasText(ctx, `《${title}》`, innerW - 72);

        const topBlock = 158;
        const quoteBlock = Math.max(120, quoteLines.length * quoteLineHeight);
        const bottomBlock = 152 + Math.max(0, titleLines.length - 1) * 28;
        const height = Math.max(528, topBlock + quoteBlock + bottomBlock);

        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.aspectRatio = `${width} / ${height}`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Archival warm paper gradient
        const bg = ctx.createLinearGradient(0, 0, width, height);
        bg.addColorStop(0, "#fdfbf7");
        bg.addColorStop(0.55, "#f9f5ec");
        bg.addColorStop(1, "#f3ecdf");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Soft warm-gold atmospheric corner glow
        const glow = ctx.createRadialGradient(width * 0.88, height * 0.12, 10, width * 0.88, height * 0.12, 300);
        glow.addColorStop(0, "rgba(199, 165, 109, 0.14)");
        glow.addColorStop(1, "rgba(199, 165, 109, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        // Fine outer hairline frame (echoing 剑阁 editorial border)
        const inset = 28;
        ctx.strokeStyle = "rgba(184, 145, 82, 0.36)";
        ctx.lineWidth = 1;
        ctx.strokeRect(inset + 0.5, inset + 0.5, width - inset * 2 - 1, height - inset * 2 - 1);

        // Crisp warm-gold corner brackets
        const corner = 14;
        ctx.strokeStyle = "#b89152";
        ctx.lineWidth = 1.6;
        const corners = [
            [[inset, inset + corner], [inset, inset], [inset + corner, inset]],
            [[width - inset - corner, inset], [width - inset, inset], [width - inset, inset + corner]],
            [[inset, height - inset - corner], [inset, height - inset], [inset + corner, height - inset]],
            [[width - inset - corner, height - inset], [width - inset, height - inset], [width - inset, height - inset - corner]],
        ];
        for (const pts of corners) {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            ctx.lineTo(pts[1][0], pts[1][1]);
            ctx.lineTo(pts[2][0], pts[2][1]);
            ctx.stroke();
        }

        // Top eyebrow label
        ctx.fillStyle = "#9a7339";
        ctx.font = `600 13px ${sansFont}`;
        ctx.textBaseline = "top";
        ctx.fillText("✦  EXCERPT · 剑阁手记摘录", padX, 62);

        // Hairline under eyebrow
        ctx.strokeStyle = "rgba(184, 145, 82, 0.3)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, 92);
        ctx.lineTo(width - padX, 92);
        ctx.stroke();

        // Refined pale gold opening quote mark
        ctx.fillStyle = "rgba(184, 145, 82, 0.34)";
        ctx.font = `700 62px ${serifFont}`;
        ctx.fillText("“", padX - 6, 106);

        // Quote body text
        ctx.fillStyle = "#161b24";
        ctx.font = `500 ${quoteFontSize}px ${serifFont}`;
        let y = topBlock;
        for (const line of quoteLines) {
            ctx.fillText(line, padX, y);
            y += quoteLineHeight;
        }

        // Footer hairline
        const footerTop = height - bottomBlock + 24;
        ctx.strokeStyle = "rgba(15, 23, 42, 0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, footerTop);
        ctx.lineTo(width - padX, footerTop);
        ctx.stroke();

        // Article title
        ctx.fillStyle = "#1e293b";
        ctx.font = `600 18px ${sansFont}`;
        let ty = footerTop + 22;
        for (const line of titleLines) {
            ctx.fillText(line, padX, ty);
            ty += 28;
        }

        // Author & source
        ctx.fillStyle = "#64748b";
        ctx.font = `500 14px ${sansFont}`;
        ctx.fillText("Killian Yang  ·  killian.com.cn/blog/", padX, ty + 10);

        // Subtle gold seal mark in bottom-right
        const sealX = width - padX - 18;
        const sealY = height - 66;
        ctx.strokeStyle = "rgba(184, 145, 82, 0.72)";
        ctx.lineWidth = 1.25;
        ctx.strokeRect(sealX - 16, sealY - 16, 32, 32);
        ctx.fillStyle = "#9a7339";
        ctx.font = `600 15px ${serifFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("剑", sealX, sealY + 1);
        ctx.textAlign = "start";
    }

    async function copyPlainText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch {
                // Fall back to execCommand below
            }
        }
        try {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            ta.style.pointerEvents = "none";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            return ok;
        } catch {
            return false;
        }
    }

    // ---- Main Engagement Controller ----
    function initBlogEngage() {
        const mount = document.getElementById("blog-engage");
        if (!mount) return;

        const slug = (mount.dataset.slug || "").trim();
        const title = (mount.dataset.title || document.querySelector("article h1")?.textContent || document.title).trim();
        const articleBody = document.querySelector(".article-body");
        if (!slug) return;

        const apiUrl = resolveApiUrl();

        // 1. Top reading progress bar
        initReadingProgress(articleBody);

        // State
        const state = {
            persisted: false,
            loaded: false,
            serverClaps: 0,
            localClaps: Math.max(0, Math.min(MAX_LOCAL_CLAPS, Number(readStorage(STORAGE_CLAP_PREFIX + slug, "0")) || 0)),
            pendingDelta: 0,
            clapTimer: null,
            readers: 0,
            finished: false,
            comments: [],
            localComments: readJsonStorage(STORAGE_COMMENTS_PREFIX + slug, []),
            selectedTag: "",
            submitting: false,
        };

        if (!Array.isArray(state.localComments)) {
            state.localComments = [];
        }

        // ---- Build DOM safely (no innerHTML with any dynamic data) ----
        mount.textContent = "";

        // Sentinel for IntersectionObserver
        const sentinel = createEl("div", "engage-sentinel");
        sentinel.setAttribute("aria-hidden", "true");
        mount.appendChild(sentinel);

        // Milestone inscription
        const milestoneEl = createEl("p", "engage-milestone");
        milestoneEl.setAttribute("aria-live", "polite");
        mount.appendChild(milestoneEl);

        // Action Bar (Clap + Sound + Quote Card)
        const actionBar = createEl("div", "engage-bar");

        const clapGroup = createEl("div", "engage-clap-group");

        const clapBtn = createEl("button", "engage-clap-btn");
        clapBtn.type = "button";
        clapBtn.setAttribute("aria-label", "击节留痕点赞");

        const clapSparkAnchor = createEl("span", "engage-clap-sparks");
        clapSparkAnchor.setAttribute("aria-hidden", "true");
        clapBtn.appendChild(clapSparkAnchor);

        const clapIcon = createSvgIcon([
            "M12 3l1.9 5.3L19.2 10l-5.3 1.9L12 17.2l-1.9-5.3L4.8 10l5.3-1.7L12 3z",
            "M5 19h14",
        ], "0 0 24 24", 16);
        clapBtn.appendChild(clapIcon);

        const clapLabelEl = createEl("span", "engage-clap-label", "击节留痕");
        clapBtn.appendChild(clapLabelEl);

        const clapCountEl = createEl("span", "engage-clap-count", "0");
        clapBtn.appendChild(clapCountEl);

        const clapFloatEl = createEl("span", "engage-clap-float");
        clapFloatEl.setAttribute("aria-hidden", "true");
        clapBtn.appendChild(clapFloatEl);

        clapGroup.appendChild(clapBtn);

        // Subtle mute toggle for pentatonic chime
        const soundBtn = createEl("button", "engage-sound-btn");
        soundBtn.type = "button";
        const updateSoundBtn = () => {
            const muted = isSoundMuted() || isReducedMotion();
            soundBtn.setAttribute("aria-pressed", String(!muted));
            soundBtn.setAttribute("aria-label", muted ? "开启击节五声轻鸣" : "静音击节轻鸣");
            soundBtn.title = muted ? "轻鸣已静音，点击开启" : "击节五声轻鸣已开启，点击静音";
            soundBtn.classList.toggle("is-muted", muted);
            soundBtn.textContent = "";
            soundBtn.appendChild(
                createSvgIcon(
                    muted
                        ? ["M11 5L6 9H2v6h4l5 4V5z", "M22 9l-6 6", "M16 9l6 6"]
                        : ["M11 5L6 9H2v6h4l5 4V5z", "M15.54 8.46a5 5 0 0 1 0 7.07", "M19.07 4.93a10 10 0 0 1 0 14.14"],
                    "0 0 24 24",
                    15
                )
            );
        };
        updateSoundBtn();
        soundBtn.addEventListener("click", () => {
            const nextMuted = !isSoundMuted();
            setSoundMuted(nextMuted);
            updateSoundBtn();
            if (!nextMuted) playPentatonicChime(0);
        });
        clapGroup.appendChild(soundBtn);

        // Quote card entry button
        const quoteEntryBtn = createEl("button", "engage-quote-btn");
        quoteEntryBtn.type = "button";
        quoteEntryBtn.appendChild(
            createSvgIcon([
                "M7 7h4v4H7z",
                "M11 11c0 2.8-1.6 4.7-4 5.5",
                "M14 7h4v4h-4z",
                "M18 11c0 2.8-1.6 4.7-4 5.5",
            ], "0 0 24 24", 15)
        );
        quoteEntryBtn.appendChild(createEl("span", "", "摘录本文金句"));

        actionBar.appendChild(clapGroup);
        actionBar.appendChild(quoteEntryBtn);
        mount.appendChild(actionBar);

        const clapMetaEl = createEl("p", "engage-clap-meta");
        mount.appendChild(clapMetaEl);

        // ---- Comments Section ----
        const commentsSection = createEl("div", "engage-comments");
        const commentsHead = createEl("div", "engage-comments-head");
        const headLeft = createEl("div", "engage-comments-title-wrap");
        headLeft.appendChild(createEl("h2", "engage-comments-title", "留一句话"));
        const commentCountBadge = createEl("span", "engage-comments-count", "0 条");
        headLeft.appendChild(commentCountBadge);
        commentsHead.appendChild(headLeft);

        const modeNoticeEl = createEl("p", "engage-mode-notice");
        commentsHead.appendChild(modeNoticeEl);
        commentsSection.appendChild(commentsHead);

        // Form
        const form = createEl("form", "engage-form");
        form.noValidate = true;

        const formRow = createEl("div", "engage-form-row");
        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.className = "engage-input";
        nameInput.name = "name";
        nameInput.maxLength = MAX_NAME_LEN;
        nameInput.placeholder = "称呼（选填，默认「过客」）";
        nameInput.autocomplete = "nickname";
        nameInput.setAttribute("aria-label", "称呼（选填，默认过客）");
        formRow.appendChild(nameInput);

        const tagGroup = createEl("div", "engage-tags");
        tagGroup.setAttribute("role", "group");
        tagGroup.setAttribute("aria-label", "可选短标签");
        const tagButtons = ALLOWED_TAGS.map((tag) => {
            const btn = createEl("button", "engage-tag-chip", tag);
            btn.type = "button";
            btn.setAttribute("aria-pressed", "false");
            btn.addEventListener("click", () => {
                state.selectedTag = state.selectedTag === tag ? "" : tag;
                for (const other of tagButtons) {
                    const active = other.textContent === state.selectedTag;
                    other.classList.toggle("is-active", active);
                    other.setAttribute("aria-pressed", String(active));
                }
            });
            tagGroup.appendChild(btn);
            return btn;
        });
        formRow.appendChild(tagGroup);
        form.appendChild(formRow);

        const textInput = document.createElement("textarea");
        textInput.className = "engage-textarea";
        textInput.name = "text";
        textInput.rows = 3;
        textInput.maxLength = MAX_TEXT_LEN;
        textInput.placeholder = "留下一句话、一个疑问，或打个招呼…";
        textInput.setAttribute("aria-label", "留言内容");
        form.appendChild(textInput);

        const formFooter = createEl("div", "engage-form-footer");
        const statusWrap = createEl("div", "engage-form-meta");
        const charCountEl = createEl("span", "engage-char-count", `0/${MAX_TEXT_LEN}`);
        const feedbackEl = createEl("span", "engage-feedback");
        feedbackEl.setAttribute("aria-live", "polite");
        statusWrap.appendChild(charCountEl);
        statusWrap.appendChild(feedbackEl);

        const submitBtn = createEl("button", "engage-submit-btn", "留下这句话");
        submitBtn.type = "submit";
        formFooter.appendChild(statusWrap);
        formFooter.appendChild(submitBtn);
        form.appendChild(formFooter);

        commentsSection.appendChild(form);

        const commentListEl = createEl("div", "engage-comment-list");
        commentsSection.appendChild(commentListEl);
        mount.appendChild(commentsSection);

        // ---- Renderers ----
        function updateClapUI() {
            const displayCount = state.persisted
                ? Math.max(0, state.serverClaps + state.pendingDelta)
                : state.localClaps;
            clapCountEl.textContent = String(displayCount);
            const maxed = state.localClaps >= MAX_LOCAL_CLAPS;
            clapBtn.classList.toggle("is-maxed", maxed);
            clapBtn.classList.toggle("has-clapped", state.localClaps > 0);
            clapLabelEl.textContent = maxed ? "已满十击 · 谢知音" : "击节留痕";

            if (state.persisted) {
                clapMetaEl.textContent = state.localClaps > 0
                    ? `本篇已击节 ${state.localClaps}/${MAX_LOCAL_CLAPS} 次`
                    : "可连点表达共鸣（单篇最多 10 次）";
            } else {
                clapMetaEl.textContent = state.localClaps > 0
                    ? `已击节 ${state.localClaps}/${MAX_LOCAL_CLAPS} 次（本地预览态）`
                    : "可连点表达共鸣（轻鸣可随时静音）";
            }
        }

        function updateMilestoneUI() {
            if (!state.finished) return;
            if (state.persisted && state.readers > 0) {
                milestoneEl.textContent = `✦ 你是第 ${state.readers} 位读完这篇的同行者`;
            } else {
                milestoneEl.textContent = "✦ 感谢读完这一篇";
            }
            milestoneEl.classList.add("is-visible");
        }

        function updateModeNotice() {
            if (state.persisted) {
                modeNoticeEl.textContent = "";
                modeNoticeEl.hidden = true;
            } else if (state.loaded) {
                modeNoticeEl.textContent = "云端存储待开启，当前仅本机可见；开启后全网读者可见";
                modeNoticeEl.hidden = false;
            } else {
                modeNoticeEl.textContent = "";
                modeNoticeEl.hidden = true;
            }
        }

        function renderComments() {
            const list = state.persisted ? state.comments : state.localComments;
            commentCountBadge.textContent = `${list.length} 条`;
            commentListEl.textContent = "";

            if (!list.length) {
                commentListEl.appendChild(createEl("p", "engage-empty", "还没有留言，欢迎留下第一句想法。"));
                return;
            }

            const frag = document.createDocumentFragment();
            for (const item of list) {
                if (!item || typeof item.text !== "string") continue;
                const card = createEl("article", "engage-comment-item");

                const meta = createEl("div", "engage-comment-meta");
                const author = createEl("strong", "engage-comment-author", item.name || "过客");
                meta.appendChild(author);

                if (item.tag && ALLOWED_TAGS.includes(item.tag)) {
                    meta.appendChild(createEl("span", "engage-comment-tag", item.tag));
                }

                const timeText = formatTime(item.t);
                if (timeText) {
                    const timeEl = createEl("time", "engage-comment-time", timeText);
                    meta.appendChild(timeEl);
                }

                const body = createEl("p", "engage-comment-body", item.text);

                card.appendChild(meta);
                card.appendChild(body);
                frag.appendChild(card);
            }
            commentListEl.appendChild(frag);
        }

        // ---- Clap Burst Sparks ----
        function spawnSparks() {
            if (isReducedMotion()) return;
            const count = 7;
            for (let i = 0; i < count; i++) {
                const spark = createEl("span", "engage-spark");
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
                const dist = 24 + Math.random() * 20;
                const dx = Math.cos(angle) * dist;
                const dy = Math.sin(angle) * dist - 6;
                spark.style.setProperty("--dx", `${dx.toFixed(1)}px`);
                spark.style.setProperty("--dy", `${dy.toFixed(1)}px`);
                spark.style.setProperty("--size", `${(3 + Math.random() * 2.5).toFixed(1)}px`);
                clapSparkAnchor.appendChild(spark);
                window.setTimeout(() => spark.remove(), 560);
            }
        }

        function triggerClapVisuals(currentLocal) {
            if (!isReducedMotion()) {
                clapBtn.classList.remove("is-bouncing");
                void clapBtn.offsetWidth;
                clapBtn.classList.add("is-bouncing");
                spawnSparks();

                clapFloatEl.textContent = `+${currentLocal}`;
                clapFloatEl.classList.remove("is-rising");
                void clapFloatEl.offsetWidth;
                clapFloatEl.classList.add("is-rising");
            }
            playPentatonicChime(currentLocal - 1);
        }

        async function flushClaps({ keepalive = false } = {}) {
            if (state.clapTimer !== null) {
                window.clearTimeout(state.clapTimer);
                state.clapTimer = null;
            }
            const delta = state.pendingDelta;
            if (delta <= 0) return;
            state.pendingDelta = 0;

            if (!apiUrl || !state.persisted) {
                updateClapUI();
                return;
            }

            const payload = JSON.stringify({ slug, action: "clap", delta });
            if (keepalive && typeof fetch === "function") {
                try {
                    fetch(apiUrl, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: payload,
                        keepalive: true,
                    }).catch(() => {});
                } catch {
                    // Ignore
                }
                return;
            }

            const res = await fetchJson(apiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: payload,
            });
            if (res.ok && res.data && res.data.persisted && Number.isFinite(Number(res.data.claps))) {
                state.serverClaps = Number(res.data.claps);
            } else if (res.status === 503 || (res.data && res.data.persisted === false)) {
                state.persisted = false;
                updateModeNotice();
            } else if (res.status === 429) {
                clapMetaEl.textContent = "这一小时击节已达上限，感谢你的厚爱";
            }
            updateClapUI();
        }

        clapBtn.addEventListener("click", () => {
            if (state.localClaps >= MAX_LOCAL_CLAPS) {
                if (!isReducedMotion()) {
                    clapBtn.classList.remove("is-bouncing");
                    void clapBtn.offsetWidth;
                    clapBtn.classList.add("is-bouncing");
                }
                playPentatonicChime(MAX_LOCAL_CLAPS - 1);
                return;
            }
            state.localClaps += 1;
            writeStorage(STORAGE_CLAP_PREFIX + slug, String(state.localClaps));
            if (state.persisted) {
                state.pendingDelta += 1;
            }
            triggerClapVisuals(state.localClaps);
            updateClapUI();

            if (state.persisted && apiUrl) {
                if (state.clapTimer !== null) window.clearTimeout(state.clapTimer);
                state.clapTimer = window.setTimeout(() => {
                    flushClaps();
                }, CLAP_DEBOUNCE_MS);
            }
        });

        window.addEventListener("pagehide", () => {
            if (state.pendingDelta > 0) flushClaps({ keepalive: true });
        });

        // ---- Finish Reading Milestone ----
        async function markFinished() {
            if (state.finished) return;
            state.finished = true;

            if (apiUrl && state.persisted) {
                const finishKey = STORAGE_FINISH_PREFIX + slug;
                const lastFinish = Number(readStorage(finishKey, "0")) || 0;
                const dayMs = 24 * 60 * 60 * 1000;
                if (Date.now() - lastFinish >= dayMs) {
                    const res = await fetchJson(apiUrl, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ slug, action: "finish" }),
                    });
                    if (res.ok && res.data && res.data.persisted) {
                        state.readers = Math.max(state.readers, Number(res.data.readers) || 0);
                        writeStorage(finishKey, String(Date.now()));
                    } else if (res.status === 503 || (res.data && res.data.persisted === false)) {
                        state.persisted = false;
                        updateModeNotice();
                    }
                }
            }
            updateMilestoneUI();
        }

        function initFinishObserver() {
            if (typeof IntersectionObserver !== "function") {
                markFinished();
                return;
            }
            const observer = new IntersectionObserver(
                (entries) => {
                    for (const entry of entries) {
                        if (entry.isIntersecting) {
                            observer.disconnect();
                            markFinished();
                            break;
                        }
                    }
                },
                { rootMargin: "0px 0px -40px 0px", threshold: 0.05 }
            );
            observer.observe(sentinel);
        }

        // ---- Comment Form Handling ----
        textInput.addEventListener("input", () => {
            const len = Array.from(textInput.value).length;
            charCountEl.textContent = `${len}/${MAX_TEXT_LEN}`;
            charCountEl.classList.toggle("is-near-limit", len >= MAX_TEXT_LEN - 20);
            if (feedbackEl.textContent) feedbackEl.textContent = "";
        });

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            if (state.submitting) return;

            const text = textInput.value.trim();
            const textLen = Array.from(text).length;
            if (!textLen) {
                feedbackEl.textContent = "先写一句想说的话吧";
                textInput.focus();
                return;
            }
            if (textLen > MAX_TEXT_LEN) {
                feedbackEl.textContent = `内容不能超过 ${MAX_TEXT_LEN} 字`;
                return;
            }

            const rawName = nameInput.value.replace(/[\r\n]+/g, " ").trim();
            const name = Array.from(rawName).slice(0, MAX_NAME_LEN).join("") || "过客";
            const tag = ALLOWED_TAGS.includes(state.selectedTag) ? state.selectedTag : "";

            state.submitting = true;
            submitBtn.disabled = true;
            submitBtn.textContent = "留墨中…";
            feedbackEl.textContent = "";

            const saveLocalComment = (hintText) => {
                const localItem = {
                    id: "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                    t: Date.now(),
                    name,
                    text,
                    tag,
                };
                state.localComments = [localItem, ...state.localComments].slice(0, 50);
                writeStorage(STORAGE_COMMENTS_PREFIX + slug, JSON.stringify(state.localComments));
                state.persisted = false;
                updateModeNotice();
                renderComments();
                textInput.value = "";
                charCountEl.textContent = `0/${MAX_TEXT_LEN}`;
                feedbackEl.textContent = hintText;
            };

            try {
                if (!apiUrl || !state.persisted) {
                    saveLocalComment("已暂存于本机浏览器");
                    return;
                }

                const res = await fetchJson(apiUrl, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ slug, action: "comment", name, text, tag }),
                });

                if (res.ok && res.data && res.data.ok && res.data.item) {
                    state.comments = [res.data.item, ...state.comments].slice(0, 50);
                    renderComments();
                    textInput.value = "";
                    charCountEl.textContent = `0/${MAX_TEXT_LEN}`;
                    feedbackEl.textContent = "留言已留下，谢谢你的声音";
                } else if (res.status === 429) {
                    const wait = Number(res.data?.wait) || 60;
                    feedbackEl.textContent = `发言稍快，请 ${wait} 秒后再试`;
                } else if (res.status === 503 || res.status === 0 || (res.data && res.data.persisted === false)) {
                    saveLocalComment("云端暂不可用，已保存在本机");
                } else if (res.data && res.data.error) {
                    feedbackEl.textContent = "未能提交，请检查内容后重试";
                } else {
                    saveLocalComment("已暂存于本机浏览器");
                }
            } finally {
                state.submitting = false;
                submitBtn.disabled = false;
                submitBtn.textContent = "留下这句话";
            }
        });

        // ---- Quote Card Modal & Text Selection Popover ----
        const candidateQuotes = extractCandidateQuotes(articleBody);
        let candidateIndex = 0;
        let activeModal = null;

        function closeQuoteModal() {
            if (!activeModal) return;
            document.removeEventListener("keydown", onModalKeydown);
            activeModal.remove();
            activeModal = null;
        }

        function onModalKeydown(e) {
            if (e.key === "Escape") closeQuoteModal();
        }

        function openQuoteModal(initialQuote, { allowCycle = false } = {}) {
            closeQuoteModal();
            let currentQuote = (initialQuote || "").trim();
            if (!currentQuote) {
                currentQuote = candidateQuotes[0] || title;
            }

            const backdrop = createEl("div", "quote-modal-backdrop");
            backdrop.setAttribute("role", "dialog");
            backdrop.setAttribute("aria-modal", "true");
            backdrop.setAttribute("aria-label", "金句摘录卡片");

            const dialog = createEl("div", "quote-modal");
            dialog.tabIndex = -1;

            const head = createEl("div", "quote-modal-head");
            const titleEl = createEl("strong", "quote-modal-title", "金句书签卡");
            const headActions = createEl("div", "quote-modal-head-actions");

            const canvas = document.createElement("canvas");
            canvas.className = "quote-canvas";
            canvas.setAttribute("aria-label", "金句书签预览图");

            const closeBtn = createEl("button", "quote-close-btn", "×");
            closeBtn.type = "button";
            closeBtn.setAttribute("aria-label", "关闭金句卡片");
            closeBtn.addEventListener("click", closeQuoteModal);
            headActions.appendChild(closeBtn);

            head.appendChild(titleEl);
            head.appendChild(headActions);
            dialog.appendChild(head);

            const stage = createEl("div", "quote-canvas-stage");
            stage.appendChild(canvas);
            dialog.appendChild(stage);

            // Interactive quote picker + live editor
            const picker = createEl("div", "quote-picker");
            const pickerHint = createEl(
                "div",
                "quote-picker-hint",
                "选一句喜欢的，或直接编辑想摘录的句子（在正文划选文字也可直接摘录）"
            );
            picker.appendChild(pickerHint);

            const chipButtons = [];
            const uniqueOptions = [];
            const seenOptions = new Set();
            const pushOption = (q) => {
                const clean = String(q || "").trim();
                if (!clean || seenOptions.has(clean)) return;
                seenOptions.add(clean);
                uniqueOptions.push(clean);
            };
            if (!allowCycle && currentQuote) pushOption(currentQuote);
            for (const q of candidateQuotes.slice(0, 5)) pushOption(q);

            const syncQuote = (nextText, { syncInput = true } = {}) => {
                const trimmed = Array.from(String(nextText || "").replace(/\s+/g, " ").trim())
                    .slice(0, MAX_QUOTE_LEN)
                    .join("");
                currentQuote = trimmed || candidateQuotes[0] || title;
                if (syncInput) editor.value = currentQuote;
                for (const { btn, text } of chipButtons) {
                    const active = text === currentQuote;
                    btn.classList.toggle("is-active", active);
                    btn.setAttribute("aria-pressed", active ? "true" : "false");
                }
                renderQuoteCanvas(canvas, { quote: currentQuote, title });
            };

            if (uniqueOptions.length > 0) {
                const chipsWrap = createEl("div", "quote-chips");
                uniqueOptions.forEach((optText, idx) => {
                    const preview = Array.from(optText).length > 34
                        ? `${Array.from(optText).slice(0, 34).join("")}…`
                        : optText;
                    const chip = createEl("button", "quote-chip");
                    chip.type = "button";
                    chip.title = optText;
                    const num = createEl("span", "quote-chip-idx", `0${idx + 1}`);
                    const label = createEl("span", "quote-chip-text", preview);
                    chip.appendChild(num);
                    chip.appendChild(label);
                    chip.addEventListener("click", () => {
                        candidateIndex = idx;
                        syncQuote(optText);
                    });
                    chipButtons.push({ btn: chip, text: optText });
                    chipsWrap.appendChild(chip);
                });
                picker.appendChild(chipsWrap);
            }

            const editor = createEl("textarea", "quote-editor");
            editor.rows = 2;
            editor.maxLength = MAX_QUOTE_LEN;
            editor.placeholder = "也可以直接输入或粘贴你想做成书签的那一句话…";
            editor.setAttribute("aria-label", "自定义摘录金句");
            editor.value = currentQuote;
            editor.addEventListener("input", () => {
                syncQuote(editor.value, { syncInput: false });
            });
            picker.appendChild(editor);
            dialog.appendChild(picker);

            const actions = createEl("div", "quote-modal-actions");
            const copyBtn = createEl("button", "quote-action-btn", "一键复制引文");
            copyBtn.type = "button";
            copyBtn.addEventListener("click", async () => {
                const shareUrl = `https://killian.com.cn/blog/article/${slug}/`;
                const textToCopy = `「${currentQuote}」\n—— Killian Yang《${title}》\n${shareUrl}`;
                const ok = await copyPlainText(textToCopy);
                copyBtn.textContent = ok ? "已复制引文 ✓" : "复制失败";
                window.setTimeout(() => {
                    copyBtn.textContent = "一键复制引文";
                }, 1800);
            });

            const saveBtn = createEl("button", "quote-action-btn quote-action-btn--primary", "保存图片");
            saveBtn.type = "button";
            saveBtn.addEventListener("click", () => {
                try {
                    const dataUrl = canvas.toDataURL("image/png");
                    const link = document.createElement("a");
                    link.href = dataUrl;
                    link.download = `killian-quote-${slug}.png`;
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    saveBtn.textContent = "已保存书签 ✓";
                    window.setTimeout(() => {
                        saveBtn.textContent = "保存图片";
                    }, 1800);
                } catch {
                    saveBtn.textContent = "保存失败";
                }
            });

            actions.appendChild(copyBtn);
            actions.appendChild(saveBtn);
            dialog.appendChild(actions);

            backdrop.appendChild(dialog);
            backdrop.addEventListener("click", (e) => {
                if (e.target === backdrop) closeQuoteModal();
            });

            document.body.appendChild(backdrop);
            activeModal = backdrop;
            document.addEventListener("keydown", onModalKeydown);

            syncQuote(currentQuote);
            dialog.focus({ preventScroll: true });
        }

        quoteEntryBtn.addEventListener("click", () => {
            const pick = candidateQuotes[candidateIndex % Math.max(1, candidateQuotes.length)] || title;
            openQuoteModal(pick, { allowCycle: true });
        });

        // Floating selection popover
        const popover = createEl("button", "quote-popover");
        popover.type = "button";
        popover.hidden = true;
        popover.appendChild(createEl("span", "quote-popover-star", "✦"));
        popover.appendChild(createEl("span", "", "摘录金句"));
        document.body.appendChild(popover);

        let selectedQuoteText = "";
        function hidePopover() {
            popover.hidden = true;
            selectedQuoteText = "";
        }

        popover.addEventListener("mousedown", (e) => {
            e.preventDefault();
        });
        popover.addEventListener("click", () => {
            const text = selectedQuoteText;
            hidePopover();
            if (text) {
                try {
                    window.getSelection()?.removeAllRanges();
                } catch {
                    // Ignore
                }
                openQuoteModal(text, { allowCycle: false });
            }
        });

        function checkSelection() {
            if (!articleBody || activeModal) {
                hidePopover();
                return;
            }
            const sel = window.getSelection ? window.getSelection() : null;
            if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
                hidePopover();
                return;
            }
            const range = sel.getRangeAt(0);
            const common = range.commonAncestorContainer;
            const ancestorEl = common.nodeType === 1 ? common : common.parentElement;
            if (!ancestorEl || !articleBody.contains(ancestorEl)) {
                hidePopover();
                return;
            }

            const cleaned = sel.toString().replace(/\s+/g, " ").trim();
            const len = Array.from(cleaned).length;
            if (len < MIN_QUOTE_LEN || len > MAX_QUOTE_LEN) {
                hidePopover();
                return;
            }

            const rect = range.getBoundingClientRect();
            if (!rect || (rect.width === 0 && rect.height === 0)) {
                hidePopover();
                return;
            }

            selectedQuoteText = cleaned;
            popover.hidden = false;

            const popW = popover.offsetWidth || 104;
            const popH = popover.offsetHeight || 34;
            const margin = 12;
            const rawLeft = rect.left + rect.width / 2 - popW / 2;
            const left = Math.max(margin, Math.min(window.innerWidth - popW - margin, rawLeft));
            const preferTop = rect.top - popH - 10;
            const top = preferTop >= 56 ? preferTop : Math.min(window.innerHeight - popH - margin, rect.bottom + 10);

            popover.style.left = `${Math.round(left)}px`;
            popover.style.top = `${Math.round(top)}px`;
        }

        let selTimer = null;
        function scheduleSelectionCheck() {
            if (selTimer !== null) window.clearTimeout(selTimer);
            selTimer = window.setTimeout(checkSelection, 40);
        }

        document.addEventListener("mouseup", scheduleSelectionCheck);
        document.addEventListener("touchend", scheduleSelectionCheck, { passive: true });
        document.addEventListener("selectionchange", scheduleSelectionCheck);
        window.addEventListener("scroll", () => {
            if (!popover.hidden) hidePopover();
        }, { passive: true });

        // ---- Initial Load ----
        async function loadInitialData() {
            if (!apiUrl) {
                state.persisted = false;
                state.loaded = true;
                updateModeNotice();
                updateClapUI();
                renderComments();
                initFinishObserver();
                return;
            }

            const res = await fetchJson(`${apiUrl}?slug=${encodeURIComponent(slug)}`, {
                method: "GET",
            });

            if (res.ok && res.data && res.data.ok && res.data.persisted) {
                state.persisted = true;
                state.serverClaps = Math.max(0, Number(res.data.claps) || 0);
                state.readers = Math.max(0, Number(res.data.readers) || 0);
                state.comments = Array.isArray(res.data.comments) ? res.data.comments : [];
            } else {
                state.persisted = false;
            }

            state.loaded = true;
            updateModeNotice();
            updateClapUI();
            renderComments();
            initFinishObserver();
        }

        updateClapUI();
        renderComments();
        loadInitialData();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initBlogEngage);
    } else {
        initBlogEngage();
    }
})();
