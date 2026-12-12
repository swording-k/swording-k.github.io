/* =========================================================================
 * Module A (v3): Semantic Lancet Sword Cursor + Dynamic Follow Hover Label
 * Morphs cleanly across weapons, essays, cases, booking calls, life photos,
 * QR codes, and external links; gracefully disabled on touch & reduced-motion.
 * ========================================================================= */

const fineHoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)");
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
const copyLinkSelector = 'a[href^="tel:"], a[href^="mailto:"]';

const STATE_BASE_TILT = {
    default: -32,
    weapon: -18,
    "book-call": -24,
    book: -26,
    blog: -26,
    ink: -22,
    visit: -20,
    qr: -30,
    copy: -30,
    capability: -28,
    open: -26
};

const STATE_BASE_SCALE = {
    default: 1,
    weapon: 1.08,
    "book-call": 1.06,
    book: 1.05,
    blog: 1.04,
    ink: 1.05,
    visit: 1.04,
    qr: 1.04,
    copy: 1.04,
    capability: 1.03,
    open: 1.04
};

function isAllowed() {
    return (
        fineHoverMedia.matches &&
        !reducedMotionMedia.matches &&
        !document.documentElement.classList.contains("mobile-reading")
    );
}

function resolveSemanticState(target) {
    if (!(target instanceof Element)) return { state: "default", label: "" };

    const explicit = target.closest("[data-cursor-label]");
    if (explicit) {
        return {
            state: explicit.dataset.cursorState || "open",
            label: explicit.dataset.cursorLabel || ""
        };
    }

    if (target.closest(".weapon-armory, .blade-stage, .armory-weapon")) {
        return { state: "weapon", label: "DRAG / SWITCH" };
    }
    if (target.closest("#life-carousel, .life-carousel")) {
        return { state: "ink", label: "NEXT PHOTO" };
    }
    if (target.closest("[data-lightbox-image], [data-lightbox-src], .qr-block")) {
        return { state: "qr", label: "SCAN QR" };
    }
    if (target.closest(copyLinkSelector)) {
        return { state: "copy", label: "COPY" };
    }
    if (target.closest('a[href*="/blog"], .blog-card')) {
        return { state: "blog", label: "READ ESSAY" };
    }
    if (target.closest(".engagement-cta, .engagement-column, .engagement-col-link")) {
        return { state: "book-call", label: "BOOK CALL ↗" };
    }
    if (
        target.closest(
            ".epic-library, .epic-desk, .epic-book, .epic-book-wrap, .epic-book-canvas, .featured-project, .project-card, [data-read], .epic-chapter"
        )
    ) {
        return { state: "book", label: "OPEN CASE ↗" };
    }
    if (
        target.closest(
            'a[target="_blank"], .contact-link[target="_blank"], .social-link-card[href], .life-entry-card[href]'
        )
    ) {
        return { state: "visit", label: "VISIT ↗" };
    }
    if (target.closest(".capability-card")) {
        return { state: "capability", label: "" };
    }
    if (
        target.closest(
            'a, button, [role="button"], .nav-link, .sword-toc-link, .sound-toggle'
        )
    ) {
        return { state: "open", label: "OPEN" };
    }

    return { state: "default", label: "" };
}

function initSwordCursor() {
    let mounted = false;
    let root = null;
    let canvas = null;
    let ctx = null;
    let bladeEl = null;
    let pillEl = null;
    let pillTextEl = null;
    let burstEl = null;

    let pointerX = -120;
    let pointerY = -120;
    let curX = -120;
    let curY = -120;
    let pillX = -120;
    let pillY = -120;
    let lastX = -120;
    let lastY = -120;
    let tilt = -32;
    let targetTilt = -32;
    let scale = 1;
    let targetScale = 1;
    let pressed = false;
    let visible = false;
    let rafId = 0;
    let flashTimer = 0;
    let copyGeneration = 0;
    let pointerTarget = null;
    let currentState = "default";
    let currentLabel = "";
    const trail = [];

    function resizeCanvas() {
        if (!canvas || !ctx) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(window.innerWidth * dpr);
        canvas.height = Math.round(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function restTilt() {
        return STATE_BASE_TILT[currentState] ?? -32;
    }

    function restScale() {
        return pressed ? 0.86 : (STATE_BASE_SCALE[currentState] ?? 1);
    }

    function applyLabel(state, label) {
        if (!root || !pillEl || !pillTextEl) return;
        currentState = state;
        currentLabel = label;
        root.dataset.state = state;
        root.dataset.hasLabel = String(Boolean(label));
        pillTextEl.textContent = label;
        targetScale = restScale();
    }

    function drawTrail(now) {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        while (trail.length && now - trail[0].t > 140) {
            trail.shift();
        }
        if (trail.length < 2) return;

        for (let i = 1; i < trail.length; i++) {
            const p0 = trail[i - 1];
            const p1 = trail[i];
            const age = (now - p1.t) / 140;
            const life = Math.max(0, 1 - age);
            const ratio = i / trail.length;
            const alpha = life * ratio * 0.24;
            if (alpha <= 0.01) continue;

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle =
                currentState === "weapon" || currentState === "book-call" || currentState === "copy"
                    ? `rgba(214, 180, 120, ${alpha.toFixed(3)})`
                    : `rgba(218, 228, 236, ${alpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(0.45, ratio * 1.15 * life);
            ctx.lineCap = "round";
            ctx.stroke();
        }
    }

    function tick(now) {
        rafId = 0;
        if (!mounted) return;

        curX += (pointerX - curX) * 0.56;
        curY += (pointerY - curY) * 0.56;
        pillX += (pointerX - pillX) * 0.34;
        pillY += (pointerY - pillY) * 0.34;
        tilt += (targetTilt - tilt) * 0.22;
        scale += (targetScale - scale) * 0.26;
        targetTilt += (restTilt() - targetTilt) * 0.12;

        if (bladeEl) {
            bladeEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        }

        if (pillEl) {
            const flipLeft = pillX > window.innerWidth - 170;
            const flipUp = pillY > window.innerHeight - 64;
            const offsetX = flipLeft ? -14 : 18;
            const offsetY = flipUp ? -28 : 18;
            pillEl.dataset.flip = String(flipLeft);
            pillEl.style.transform = `translate3d(${(pillX + offsetX).toFixed(1)}px, ${(pillY + offsetY).toFixed(1)}px, 0)`;
        }

        drawTrail(now);

        const moving =
            Math.abs(pointerX - curX) > 0.12 ||
            Math.abs(pointerY - curY) > 0.12 ||
            Math.abs(pointerX - pillX) > 0.18 ||
            Math.abs(pointerY - pillY) > 0.18 ||
            Math.abs(targetTilt - tilt) > 0.12 ||
            Math.abs(targetScale - scale) > 0.004 ||
            trail.length > 0;

        if (visible && moving) {
            rafId = requestAnimationFrame(tick);
        }
    }

    function kick() {
        if (!rafId && mounted) {
            rafId = requestAnimationFrame(tick);
        }
    }

    // An inertial scroll can change the target under a stationary pointer.
    function refreshHover() {
        if (!mounted || !visible || pressed || flashTimer) return;
        pointerTarget = document.elementFromPoint(pointerX, pointerY);
        const { state, label } = resolveSemanticState(pointerTarget);
        if (state !== currentState || label !== currentLabel) {
            applyLabel(state, label);
            kick();
        }
    }

    function onPointerMove(event) {
        if (!mounted || event.pointerType === "touch") return;
        if (event.target instanceof Element && event.target.closest("dialog[open]")) {
            onPointerLeave();
            return;
        }

        pointerTarget = event.target;
        pointerX = event.clientX;
        pointerY = event.clientY;

        if (!visible) {
            visible = true;
            curX = pillX = pointerX;
            curY = pillY = pointerY;
            lastX = pointerX;
            lastY = pointerY;
            root.dataset.visible = "true";
            document.documentElement.classList.add("sword-cursor-active");
        }

        const dx = pointerX - lastX;
        const dy = pointerY - lastY;
        const speed = Math.hypot(dx, dy);

        if (speed > 3) {
            const sway = Math.max(-14, Math.min(14, dx * 0.55 + dy * 0.16));
            targetTilt = restTilt() + sway;
            trail.push({ x: pointerX, y: pointerY, t: performance.now() });
            if (trail.length > 8) trail.shift();
        }

        lastX = pointerX;
        lastY = pointerY;

        if (!flashTimer) {
            const sem = resolveSemanticState(event.target);
            if (sem.state !== currentState || sem.label !== currentLabel) {
                applyLabel(sem.state, sem.label);
            }
        }

        kick();
    }

    function onPointerDown(event) {
        if (!mounted || event.pointerType === "touch") return;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("dialog[open]")) return;
        pressed = true;
        targetScale = restScale();
        targetTilt = restTilt() - 10;

        if (burstEl) {
            burstEl.style.left = `${event.clientX.toFixed(1)}px`;
            burstEl.style.top = `${event.clientY.toFixed(1)}px`;
            burstEl.classList.remove("is-slashing");
            void burstEl.offsetWidth;
            burstEl.classList.add("is-slashing");
        }

        const copyLink = target?.closest(copyLinkSelector);
        if (copyLink) {
            const raw = copyLink.getAttribute("href").replace(/^(tel:|mailto:)/i, "");
            if (raw && navigator.clipboard?.writeText) {
                const token = ++copyGeneration;
                navigator.clipboard.writeText(raw).then(() => {
                    if (token !== copyGeneration || !visible || pointerTarget?.closest?.(copyLinkSelector) !== copyLink) return;
                    clearTimeout(flashTimer);
                    applyLabel("copy", "COPIED");
                    flashTimer = window.setTimeout(() => {
                        flashTimer = 0;
                        const { state, label } = resolveSemanticState(pointerTarget);
                        applyLabel(state, label);
                    }, 1100);
                }, () => {});
            }
        }

        kick();
    }

    function onPointerUp() {
        if (!mounted) return;
        pressed = false;
        targetScale = restScale();
        kick();
    }

    function onPointerLeave() {
        if (!mounted) return;
        visible = false;
        pressed = false;
        pointerTarget = null;
        copyGeneration++;
        clearTimeout(flashTimer);
        flashTimer = 0;
        trail.length = 0;
        if (root) {
            root.dataset.visible = "false";
            root.dataset.hasLabel = "false";
        }
        document.documentElement.classList.remove("sword-cursor-active");
        if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }

    function mount() {
        if (mounted || !isAllowed()) return;
        mounted = true;

        root = document.createElement("div");
        root.className = "sword-cursor-root";
        root.setAttribute("aria-hidden", "true");
        root.dataset.visible = "false";
        root.dataset.state = "default";
        root.dataset.hasLabel = "false";

        canvas = document.createElement("canvas");
        canvas.className = "sword-cursor-trail";
        ctx = canvas.getContext("2d");

        bladeEl = document.createElement("div");
        bladeEl.className = "sword-cursor-blade";
        // Swiss horological Dauphine lancet blade — faceted cold steel + hairline gold guard
        bladeEl.innerHTML = `
            <svg viewBox="0 0 20 30" width="18" height="27" fill="none">
                <polygon points="10,0.8 10,21.2 7.7,19.4" fill="#eef2f6"/>
                <polygon points="10,0.8 12.3,19.4 10,21.2" fill="#8b97a6"/>
                <line x1="10" y1="1.6" x2="10" y2="20.6" stroke="#ffffff" stroke-width="0.45" opacity="0.65"/>
                <line x1="5.6" y1="21.4" x2="14.4" y2="21.4" stroke="#c7a56d" stroke-width="1.15" stroke-linecap="square"/>
                <line x1="10" y1="22.1" x2="10" y2="27.8" stroke="#c7a56d" stroke-width="1.15" stroke-linecap="square"/>
                <polygon points="10,27.5 11.1,28.6 10,29.7 8.9,28.6" fill="#d8bb8d"/>
            </svg>
        `;

        pillEl = document.createElement("div");
        pillEl.className = "sword-cursor-pill";
        pillEl.innerHTML = `<span class="sword-cursor-dot"></span><span class="sword-cursor-text"></span>`;
        pillTextEl = pillEl.querySelector(".sword-cursor-text");

        burstEl = document.createElement("div");
        burstEl.className = "sword-cursor-burst";

        root.append(canvas, burstEl, bladeEl, pillEl);
        document.body.appendChild(root);

        resizeCanvas();
        window.addEventListener("resize", resizeCanvas, { passive: true });
        document.addEventListener("scrollend", refreshHover);
        document.addEventListener("pointerover", refreshHover);
        document.addEventListener("pointermove", onPointerMove, { passive: true });
        document.addEventListener("pointerdown", onPointerDown, { passive: true });
        document.addEventListener("pointerup", onPointerUp, { passive: true });
        document.addEventListener("mouseleave", onPointerLeave);
        window.addEventListener("blur", onPointerLeave);
    }

    function unmount() {
        if (!mounted) return;
        onPointerLeave();
        mounted = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        window.removeEventListener("resize", resizeCanvas);
        document.removeEventListener("scrollend", refreshHover);
        document.removeEventListener("pointerover", refreshHover);
        document.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("pointerup", onPointerUp);
        document.removeEventListener("mouseleave", onPointerLeave);
        window.removeEventListener("blur", onPointerLeave);
        root?.remove();
        root = canvas = ctx = bladeEl = pillEl = pillTextEl = burstEl = null;
    }

    function syncMode() {
        if (isAllowed()) mount();
        else unmount();
    }

    fineHoverMedia.addEventListener("change", syncMode);
    reducedMotionMedia.addEventListener("change", syncMode);
    syncMode();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSwordCursor);
} else {
    initSwordCursor();
}
