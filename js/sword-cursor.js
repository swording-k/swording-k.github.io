/* =========================================================================
 * Module A: Kunwu Sword Semantic Cursor + Dynamic Hover Label
 * Desktop fine-pointer only; completely disabled on touch / coarse / reduced-motion.
 * ========================================================================= */

const fineHoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)");
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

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
        return { state: "weapon", label: "SWITCH WEAPON" };
    }
    if (target.closest("[data-thinking-orb-stage], .ai-orb-interactive")) {
        return { state: "orb", label: "SLASH · AI" };
    }
    if (target.closest("#life-carousel, .life-carousel")) {
        return { state: "ink", label: "INK · NEXT" };
    }
    if (target.closest("[data-lightbox-image], [data-lightbox-src], .qr-block")) {
        return { state: "qr", label: "SCAN QR" };
    }
    if (target.closest('a[href^="tel:"], a[href^="mailto:"]')) {
        return { state: "copy", label: "COPY" };
    }
    if (
        target.closest(
            ".epic-library, .epic-desk, .epic-book, .epic-book-wrap, .epic-book-canvas, .featured-project, .project-card, [data-read], .epic-chapter"
        )
    ) {
        return { state: "book", label: "READ / OPEN" };
    }
    if (
        target.closest(
            '.contact-link[target="_blank"], .social-link-card[href], .life-entry-card[href]'
        )
    ) {
        return { state: "visit", label: "VISIT" };
    }
    if (
        target.closest(
            'a, button, [role="button"], .nav-link, .sword-toc-link, .sound-toggle, .orb-mode-btn'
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
    let lastX = -120;
    let lastY = -120;
    let tilt = -36;
    let targetTilt = -36;
    let scale = 1;
    let targetScale = 1;
    let visible = false;
    let rafId = 0;
    let flashTimer = 0;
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

    function applyLabel(state, label) {
        if (!root || !pillEl || !pillTextEl) return;
        currentState = state;
        currentLabel = label;
        root.dataset.state = state;
        root.dataset.hasLabel = String(Boolean(label));
        pillTextEl.textContent = label;
    }

    function drawTrail(now) {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        while (trail.length && now - trail[0].t > 210) {
            trail.shift();
        }
        if (trail.length < 2) return;

        for (let i = 1; i < trail.length; i++) {
            const p0 = trail[i - 1];
            const p1 = trail[i];
            const age = (now - p1.t) / 210;
            const life = Math.max(0, 1 - age);
            const ratio = i / trail.length;
            const alpha = life * ratio * 0.48;
            if (alpha <= 0.01) continue;

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle =
                currentState === "weapon" || currentState === "copy"
                    ? `rgba(214, 178, 114, ${alpha.toFixed(3)})`
                    : `rgba(143, 210, 227, ${alpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(0.6, ratio * 2.2 * life);
            ctx.lineCap = "round";
            ctx.stroke();
        }
    }

    function tick(now) {
        rafId = 0;
        if (!mounted) return;

        curX += (pointerX - curX) * 0.42;
        curY += (pointerY - curY) * 0.42;
        tilt += (targetTilt - tilt) * 0.18;
        scale += (targetScale - scale) * 0.24;
        targetTilt += (-36 - targetTilt) * 0.08;

        if (bladeEl) {
            bladeEl.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        }

        if (pillEl) {
            const flipLeft = curX > window.innerWidth - 190;
            const offsetX = flipLeft ? -16 : 22;
            const offsetY = 18;
            pillEl.dataset.flip = String(flipLeft);
            pillEl.style.transform = `translate3d(${(curX + offsetX).toFixed(1)}px, ${(curY + offsetY).toFixed(1)}px, 0)`;
        }

        drawTrail(now);

        const moving =
            Math.abs(pointerX - curX) > 0.15 ||
            Math.abs(pointerY - curY) > 0.15 ||
            Math.abs(targetTilt - tilt) > 0.15 ||
            Math.abs(targetScale - scale) > 0.005 ||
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

    function onPointerMove(event) {
        if (!mounted || event.pointerType === "touch") return;

        pointerX = event.clientX;
        pointerY = event.clientY;

        if (!visible) {
            visible = true;
            curX = pointerX;
            curY = pointerY;
            lastX = pointerX;
            lastY = pointerY;
            root.dataset.visible = "true";
            document.documentElement.classList.add("sword-cursor-active");
        }

        const dx = pointerX - lastX;
        const dy = pointerY - lastY;
        const speed = Math.hypot(dx, dy);

        if (speed > 2.2) {
            const sway = Math.max(-22, Math.min(22, dx * 0.85 + dy * 0.25));
            targetTilt = -36 + sway;
            trail.push({ x: pointerX, y: pointerY, t: performance.now() });
            if (trail.length > 14) trail.shift();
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
        targetScale = 0.82;
        targetTilt = -48;

        if (burstEl) {
            burstEl.style.left = `${event.clientX.toFixed(1)}px`;
            burstEl.style.top = `${event.clientY.toFixed(1)}px`;
            burstEl.classList.remove("is-slashing");
            // Force restart animation cleanly
            void burstEl.offsetWidth;
            burstEl.classList.add("is-slashing");
        }

        // Copy helper on tel:/mailto: links while preserving default behavior
        const copyLink = event.target instanceof Element
            ? event.target.closest('a[href^="tel:"], a[href^="mailto:"]')
            : null;
        if (copyLink) {
            const raw = copyLink.getAttribute("href").replace(/^(tel:|mailto:)/i, "");
            if (raw && navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(raw).catch(() => {});
                clearTimeout(flashTimer);
                applyLabel("copy", "COPIED ✓");
                flashTimer = window.setTimeout(() => {
                    flashTimer = 0;
                    applyLabel("copy", "COPY");
                }, 1150);
            }
        }

        kick();
    }

    function onPointerUp() {
        if (!mounted) return;
        targetScale = 1;
        kick();
    }

    function onPointerLeave() {
        if (!mounted) return;
        visible = false;
        trail.length = 0;
        if (root) root.dataset.visible = "false";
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
        bladeEl.innerHTML = `
            <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
                <defs>
                    <linearGradient id="scBladeGrad" x1="14" y1="1" x2="14" y2="25" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="35%" stop-color="#8fd2e3"/>
                        <stop offset="76%" stop-color="#c7a56d"/>
                        <stop offset="100%" stop-color="#8f6b3c"/>
                    </linearGradient>
                </defs>
                <!-- Blade tip sits at top-center (14,1), anchored via CSS origin to pointer hotspot -->
                <path class="sc-blade-body" d="M14 1.2 L16.7 10.6 L15.2 19.6 L12.8 19.6 L11.3 10.6 Z" fill="url(#scBladeGrad)" stroke="#07080d" stroke-width="0.7" stroke-linejoin="round"/>
                <path class="sc-blade-ridge" d="M14 2.4 L14 18.8" stroke="#07080d" stroke-width="0.65" opacity="0.55"/>
                <path class="sc-blade-guard" d="M8.8 19.6 L19.2 19.6" stroke="#c7a56d" stroke-width="1.9" stroke-linecap="round"/>
                <path class="sc-blade-hilt" d="M14 20.2 L14 25.4" stroke="#d8bb8d" stroke-width="2" stroke-linecap="round"/>
                <circle class="sc-blade-pommel" cx="14" cy="26.2" r="1.5" fill="#8fd2e3"/>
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
        document.addEventListener("pointermove", onPointerMove, { passive: true });
        document.addEventListener("pointerdown", onPointerDown, { passive: true });
        document.addEventListener("pointerup", onPointerUp, { passive: true });
        document.addEventListener("mouseleave", onPointerLeave);
        window.addEventListener("blur", onPointerLeave);
    }

    function unmount() {
        if (!mounted) return;
        mounted = false;
        visible = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        clearTimeout(flashTimer);
        flashTimer = 0;
        trail.length = 0;
        document.documentElement.classList.remove("sword-cursor-active");
        window.removeEventListener("resize", resizeCanvas);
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
