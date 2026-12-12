/*!
 * Source: LeiBox (https://leibox.pantoria.cn/ai/components/sailing-toc.json) — sailing-toc, vanilla package.
 * Design reference: Emir Ayaz (https://x.com/emirayaz/status/2113414926911881647/video/1)
 * License note: Retain source notices and design-reference attribution.
 *
 * Sword Trail Chapter Navigation:
 * Uses LeiBox sailing-toc's bending cubic-bezier dashed SVG route and
 * critically-damped spring kinematics, customized with a minimalist Kunwu Sword
 * glyph tracking live document sections sorted by visual layout position.
 */

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

const SWORD_GLYPH_SVG = `
<svg class="sword-toc-wake" viewBox="0 0 34 34" aria-hidden="true">
    <ellipse cx="17" cy="17" rx="10" ry="3"></ellipse>
    <ellipse cx="17" cy="17" rx="14" ry="4"></ellipse>
</svg>
<svg class="sword-toc-glyph" viewBox="0 0 34 34" aria-hidden="true">
    <defs>
        <linearGradient id="stSwordBlade" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f7efe0"/>
            <stop offset="52%" stop-color="#c7a56d"/>
            <stop offset="100%" stop-color="#8fd2e3"/>
        </linearGradient>
    </defs>
    <!-- Minimalist Kunwu blade pointing slightly along travel tangent -->
    <path d="M17 3.5 L19.4 13.8 L17 24.5 L14.6 13.8 Z" fill="url(#stSwordBlade)" stroke="#f6f1e7" stroke-width="0.65" stroke-linejoin="round"/>
    <path d="M17 5.2 L17 21.8" stroke="#080b12" stroke-width="0.7" opacity="0.55"/>
    <path d="M11.8 19.6 L22.2 19.6" stroke="#c7a56d" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M17 20.2 L17 27.6" stroke="#c7a56d" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="17" cy="29" r="1.6" fill="#8fd2e3" stroke="#080b12" stroke-width="0.6"/>
</svg>
`;

/**
 * Mount the Sword Trail Chapter Navigation onto document.body.
 * @param {Array<{ selector: string, label: string, num: string }>} chapterSpecs
 */
export function mountSwordSailingToc(chapterSpecs = []) {
    if (typeof document === "undefined") return { destroy() {} };

    const resolved = chapterSpecs
        .map((spec) => ({
            ...spec,
            el: document.querySelector(spec.selector)
        }))
        .filter((item) => item.el);

    if (!resolved.length) return { destroy() {} };

    // Sort by actual visual vertical position (handles CSS flex `order` cleanly)
    const getOrdered = () => [...resolved].sort((a, b) => a.el.offsetTop - b.el.offsetTop);
    let chapters = getOrdered();

    const RAIL_HEIGHT = 236;
    const RAIL_TOP = 10;
    const RAIL_BOTTOM = RAIL_HEIGHT - 10;

    const root = document.createElement("aside");
    root.className = "sword-toc";
    root.setAttribute("aria-label", "章节剑影导航");
    root.dataset.ready = "false";
    root.dataset.moving = "false";

    root.innerHTML = `
        <div class="sword-toc-shell">
            <span class="sword-toc-heading">CHAPTERS</span>
            <div class="sword-toc-track" aria-hidden="true">
                <svg class="sword-toc-rail" viewBox="0 0 32 ${RAIL_HEIGHT}">
                    <path class="sword-toc-route" d="M11 ${RAIL_TOP} L11 ${RAIL_BOTTOM}"></path>
                    <circle class="sword-toc-end" cx="11" cy="${RAIL_TOP}" r="3"></circle>
                    <circle class="sword-toc-end-dot" cx="11" cy="${RAIL_TOP}" r="1.2"></circle>
                    <circle class="sword-toc-end" cx="11" cy="${RAIL_BOTTOM}" r="3"></circle>
                    <circle class="sword-toc-end-dot" cx="11" cy="${RAIL_BOTTOM}" r="1.2"></circle>
                </svg>
                <div class="sword-toc-marker">${SWORD_GLYPH_SVG}</div>
            </div>
            <nav class="sword-toc-links" aria-label="页面章节"></nav>
        </div>
    `;

    const linksWrap = root.querySelector(".sword-toc-links");
    const route = root.querySelector(".sword-toc-route");
    const marker = root.querySelector(".sword-toc-marker");
    const ripples = [...root.querySelectorAll(".sword-toc-wake ellipse")];

    const buttons = chapters.map((chapter, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sword-toc-link";
        btn.dataset.tocIndex = String(index);
        btn.dataset.tocTarget = chapter.selector;
        btn.innerHTML = `<span class="sword-toc-num">${String(index + 1).padStart(2, "0")}</span><span>${chapter.label}</span>`;
        linksWrap.appendChild(btn);
        return btn;
    });

    document.body.appendChild(root);

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopQuery = window.matchMedia("(min-width: 1400px)");
    const reduced = () => media.matches;

    let active = 0;
    let y = 28;
    let target = 28;
    let velocity = 0;
    let roll = 0;
    let yaw = 0;
    let phase = 0;
    let scrollSpeed = 0;
    let previousScroll = window.scrollY;
    let frame = 0;
    let last = 0;
    let alive = true;
    let ready = false;
    let manualNavUntil = 0;

    function buttonCenterY(index) {
        const btn = buttons[index];
        if (!btn) return 28;
        return clamp(btn.offsetTop + btn.offsetHeight / 2, 26, RAIL_HEIGHT - 26);
    }

    function draw() {
        const floatY = reduced() ? 0 : Math.sin(phase * 2.1) * 1.1;
        const center = clamp(y + floatY, 24, RAIL_HEIGHT - 24);
        const topSeg = Math.max(RAIL_TOP + 2, center - 28);
        const botSeg = Math.min(RAIL_BOTTOM - 2, center + 28);
        const bendTop = Math.max(RAIL_TOP + 2, center - 15);
        const bendBot = Math.min(RAIL_BOTTOM - 2, center + 15);

        // Authentic LeiBox sailing-toc bending cubic-bezier dashed route
        route.setAttribute(
            "d",
            `M11 ${RAIL_TOP} L11 ${topSeg.toFixed(1)} C11 ${bendTop.toFixed(1)} 23 ${bendTop.toFixed(1)} 23 ${center.toFixed(1)} C23 ${bendBot.toFixed(1)} 11 ${bendBot.toFixed(1)} 11 ${botSeg.toFixed(1)} L11 ${RAIL_BOTTOM}`
        );

        marker.style.transform = `translate3d(0, ${(center - 14).toFixed(2)}px, 0) perspective(240px) rotateY(${yaw.toFixed(1)}deg) rotateZ(${roll.toFixed(1)}deg)`;

        ripples.forEach((ripple, idx) => {
            const p = (phase / 2.6 + idx / 2) % 1;
            ripple.setAttribute("rx", (10 + p * 16).toFixed(1));
            ripple.setAttribute("ry", (3 + p * 5.5).toFixed(1));
            ripple.style.opacity = String(reduced() ? 0 : (Math.sin(p * Math.PI) ** 2) * 0.28);
        });
    }

    function select(index, snap = false) {
        const nextIdx = clamp(index, 0, buttons.length - 1);
        active = nextIdx;
        root.dataset.active = String(active);

        buttons.forEach((btn, i) => {
            const isCurrent = i === active;
            btn.classList.toggle("is-active", isCurrent);
            if (isCurrent) btn.setAttribute("aria-current", "location");
            else btn.removeAttribute("aria-current");
        });

        target = buttonCenterY(active);
        if (snap || reduced()) {
            y = target;
            velocity = 0;
            roll = 0;
            yaw = 0;
            root.dataset.moving = "false";
            draw();
        } else {
            schedule();
        }
    }

    function pickFromScroll() {
        if (!ready || performance.now() < manualNavUntil) return;
        const navHeight = document.getElementById("nav")?.offsetHeight || 76;
        const anchor = window.scrollY + navHeight + window.innerHeight * 0.28;
        let next = 0;
        for (let i = 0; i < chapters.length; i++) {
            if (chapters[i].el.offsetTop <= anchor) next = i;
        }
        const docMax = document.documentElement.scrollHeight - window.innerHeight;
        if (docMax > 0 && window.scrollY >= docMax - 12) {
            next = chapters.length - 1;
        }
        if (next !== active) select(next);
        else if (!reduced()) schedule();
    }

    function schedule() {
        if (alive && ready && desktopQuery.matches && !document.hidden && !frame) {
            frame = requestAnimationFrame(tick);
        }
    }

    function tick(now) {
        frame = 0;
        if (!alive || !desktopQuery.matches || document.hidden) {
            last = 0;
            return;
        }
        const dt = Math.min(0.032, (now - (last || now)) / 1000);
        last = now;

        if (reduced()) {
            y = target;
            velocity = roll = yaw = 0;
        } else {
            phase += dt;
            const speed = dt > 0 ? clamp((window.scrollY - previousScroll) / dt, -14000, 14000) : 0;
            scrollSpeed += (speed - scrollSpeed) * (1 - Math.exp(-dt * 10));
            // Critically-damped spring from LeiBox sailing-toc
            velocity += (180 * (target - y) - 24 * velocity) * dt;
            y += velocity * dt;
            const smooth = 1 - Math.exp(-dt * 12);
            roll += (clamp(velocity * 0.045 + scrollSpeed * 0.008, -18, 18) + Math.sin(phase * 1.8) * 1.5 - roll) * smooth;
            yaw += (clamp(velocity * 0.05 + scrollSpeed * 0.02, -32, 32) + Math.sin(phase * 0.9) * 2.5 - yaw) * smooth;
            if (Math.abs(target - y) < 0.12 && Math.abs(velocity) < 0.22) {
                y = target;
                velocity = 0;
            }
        }

        previousScroll = window.scrollY;
        draw();

        const moving = Math.abs(target - y) > 0.12 || Math.abs(velocity) > 0.22 || Math.abs(scrollSpeed) > 12;
        root.dataset.moving = String(moving);

        if (moving || !reduced()) {
            schedule();
        } else {
            last = 0;
            roll = yaw = 0;
            draw();
        }
    }

    function sweep(backwards) {
        if (reduced() || !matchMedia("(min-width:769px) and (pointer:fine)").matches) return;
        document.querySelector(".blade-sweep")?.remove();
        const beam = document.createElement("div");
        beam.className = "blade-sweep";
        beam.setAttribute("aria-hidden", "true");
        document.body.append(beam);
        const flight = beam.animate([
            { transform: "translateY(-35vh) rotate(-5deg)" },
            { transform: "translateY(118vh) rotate(-5deg)" }
        ], { duration: 490, easing: "cubic-bezier(.52,0,.17,1)", direction: backwards ? "reverse" : "normal" });
        flight.onfinish = flight.oncancel = () => beam.remove();
    }

    function navigate(index) {
        const chapter = chapters[index];
        if (!chapter?.el) return;
        const navHeight = document.getElementById("nav")?.offsetHeight || 76;
        const dest = chapter.el.id === "hero" ? 0 : Math.max(0, chapter.el.offsetTop - navHeight + 2);
        if (Math.abs(dest - window.scrollY) > 8) sweep(dest < window.scrollY);
        select(index);
        manualNavUntil = performance.now() + 750;
        window.__swordAudio?.playClick?.(index);
        const request = new CustomEvent("hall-navigate", { detail: dest, cancelable: true });
        if (!reduced() && !window.dispatchEvent(request)) return;
        window.scrollTo({
            top: dest,
            behavior: reduced() ? "auto" : "smooth"
        });
    }

    buttons.forEach((btn, idx) => {
        btn.addEventListener("click", () => navigate(idx));
        btn.addEventListener("mouseenter", () => window.__swordAudio?.playHover?.(idx));
        btn.addEventListener("keydown", (event) => {
            let next = idx;
            if (event.key === "ArrowDown") next = Math.min(buttons.length - 1, idx + 1);
            else if (event.key === "ArrowUp") next = Math.max(0, idx - 1);
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = buttons.length - 1;
            else return;
            event.preventDefault();
            buttons[next].focus({ preventScroll: true });
        });
    });

    const onScroll = () => pickFromScroll();
    const onResize = () => {
        chapters = getOrdered();
        if (ready) select(active, true);
        if (!desktopQuery.matches && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        } else if (desktopQuery.matches && ready && !reduced()) {
            schedule();
        }
    };
    const onVis = () => {
        last = 0;
        previousScroll = window.scrollY;
        if (!document.hidden && desktopQuery.matches && ready && !reduced()) schedule();
        else if (frame) {
            cancelAnimationFrame(frame);
            frame = 0;
        }
    };
    const onMotionChange = () => {
        if (reduced()) {
            if (frame) { cancelAnimationFrame(frame); frame = 0; }
            select(active, true);
        } else if (ready && desktopQuery.matches) {
            schedule();
        }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    media.addEventListener("change", onMotionChange);
    desktopQuery.addEventListener("change", onResize);

    requestAnimationFrame(() => {
        if (!alive) return;
        ready = true;
        root.dataset.ready = "true";
        pickFromScroll();
        select(active, true);
        if (!reduced() && desktopQuery.matches) schedule();
    });

    return {
        element: root,
        destroy() {
            alive = false;
            if (frame) cancelAnimationFrame(frame);
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onResize);
            document.removeEventListener("visibilitychange", onVis);
            media.removeEventListener("change", onMotionChange);
            desktopQuery.removeEventListener("change", onResize);
            root.remove();
        }
    };
}
