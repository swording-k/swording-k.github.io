/* =========================================================================
 * Module B (v3): Editorial Scroll Choreography, Staged Illumination &
 * Tactile Spring Press Rebound + 7-Chapter Sword Trail TOC
 *   Hero 剑阁 -> 01 能力矩阵 -> 02 对外承接 -> 03 重点作品 -> 近期手记 -> 生活切片 -> 04 联系
 * ========================================================================= */

import { mountSwordSailingToc } from "./leibox/sailing-toc/SwordSailingToc.js?v=2";

const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

function bindTactileInteractions() {
    const pressSelector = ".spring-press, .button, .engagement-cta, .engagement-column, .contact-link, .social-link-card";
    let activePressed = null;

    const release = () => {
        if (activePressed) {
            activePressed.classList.remove("is-pressed");
            activePressed = null;
        }
    };

    document.addEventListener(
        "pointerdown",
        (event) => {
            if (reducedMedia.matches || event.button > 0) return;
            const target = event.target instanceof Element ? event.target.closest(pressSelector) : null;
            if (!target) return;
            release();
            activePressed = target;
            target.classList.add("is-pressed");
        },
        { passive: true }
    );

    document.addEventListener("pointerup", release, { passive: true });
    document.addEventListener("pointercancel", release, { passive: true });
    window.addEventListener("blur", release, { passive: true });

    // Whole engagement ledger column triggers smooth navigation to #contact
    document.querySelectorAll(".engagement-column").forEach((col) => {
        col.addEventListener("click", (event) => {
            if (event.target instanceof Element && event.target.closest("a, button")) return;
            col.querySelector(".engagement-col-link")?.click();
        });
    });
}

function animateScrollFlow(gsap, ScrollTrigger) {
    const timers = [];

    // Move the engraved dial independently of the exhibit and its hit targets.
    const dial = document.querySelector(".meridian");
    const stage = document.querySelector(".hero-stage");
    const events = new AbortController();
    if (stage && dial) {
        const tilt = (property) => gsap.quickTo(dial, property, {
            duration: 0.75, ease: "power3.out"
        });
        const turn = tilt("rotationY");
        const lift = tilt("rotationX");
        const spin = tilt("rotation");
        gsap.set(dial, { x: 0, y: 0, xPercent: -50, yPercent: -50, transformPerspective: 950 });
        stage.addEventListener("pointermove", (event) => {
            const bounds = stage.getBoundingClientRect();
            turn(((event.clientX - bounds.left) / bounds.width - .5) * 19);
            lift(((event.clientY - bounds.top) / bounds.height - .5) * -15);
        }, { signal: events.signal, passive: true });
        stage.addEventListener("pointerleave", () => {
            turn(0);
            lift(0);
        }, { signal: events.signal });
        let angle = 0;
        let selected = stage.querySelector('[data-slot="center"]')?.dataset.weaponId;
        window.addEventListener("weaponchange", ({ detail }) => {
            if (selected === detail.weapon.id) return;
            selected = detail.weapon.id;
            angle += 30;
            spin(angle);
        }, { signal: events.signal });
    }

    // Keep the hero's natural slot. The next section covers it without an extra viewport
    // of scroll distance. On short screens the last hero links scroll into view before pinning.
    const exit = gsap.timeline({
        defaults: { duration: 1, ease: "none" },
        scrollTrigger: {
            id: "hall-depth", trigger: "#hero", pin: true, pinSpacing: false,
            start: "bottom bottom", end: "bottom top", scrub: true, anticipatePin: 1,
            refreshPriority: 1
        }
    });
    exit.to(".hero-layout", { scale: .74, yPercent: -17, opacity: 0, transformOrigin: "50% 33%" }, 0)
        .to(".hero-copy", { yPercent: -10 }, 0)
        .to(".meridian img", { rotation: 172, scale: 2.08, yPercent: 20 }, 0)
        .to(".light-dust", { scale: 1.8, y: -95, x: 40 }, 0)
        .to(".scroll-indicator", { opacity: 0, duration: .12 }, 0)
        .fromTo(".seam i", { xPercent: -100 }, { xPercent: 300 }, 0);

    // Move the contents, never the chapter anchors or the book's pointer surface.
    gsap.to("#about > .container", {
        scale: .86, y: () => innerHeight * .19, opacity: .32, transformOrigin: "50% 82%", ease: "none",
        scrollTrigger: { trigger: "#engagement", start: "top 72%", end: "top top", scrub: true, invalidateOnRefresh: true }
    });
    gsap.from(".essay-strip > a", {
        xPercent: i => (1 - i) * 90, rotation: i => (i - 1) * 8,
        scale: .82, yPercent: i => i * 5, ease: "power2.inOut",
        scrollTrigger: { trigger: ".essay-strip", start: "top 96%", end: "top 47%", scrub: true }
    });

    gsap.from(".essay-strip :is(time,h3,p)", {
        opacity: 0, ease: "none",
        scrollTrigger: { trigger: ".essay-strip", start: "top 69%", end: "top 49%", scrub: true }
    });

    // 1. Scrubbed chapter-bridge axis hairlines drawing smoothly on scroll
    document.querySelectorAll(".section-bridge-line").forEach((line) => {
        gsap.fromTo(
            line,
            { scaleX: 0, opacity: 0.15 },
            {
                scaleX: 1,
                opacity: 1,
                ease: "none",
                scrollTrigger: {
                    trigger: line,
                    start: "top 95%",
                    end: "top 52%",
                    scrub: 0.5
                }
            }
        );
    });

    // 2. Editorial chapter headers (kicker slide -> serif title rise -> intro settle)
    document.querySelectorAll(".section-shell .section-header").forEach((header) => {
        const kicker = header.querySelector(".section-kicker");
        const title = header.querySelector(".section-title");
        const intro = header.querySelector(".section-intro");

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: header,
                start: "top 94%",
                once: true
            }
        });

        if (kicker) {
            tl.fromTo(
                kicker,
                { x: -16, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.48, ease: "power2.out" },
                0
            );
        }
        if (title) {
            tl.fromTo(
                title,
                { y: 26, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.72, ease: "power3.out" },
                0.06
            );
        }
        if (intro) {
            tl.fromTo(
                intro,
                { y: 18, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.6, ease: "power2.out" },
                0.16
            );
        }
    });

    // 3. Capability Matrix (#about): portrait plate settle + sequential index illumination (01 -> 04)
    const profilePanel = document.querySelector(".profile-panel");
    if (profilePanel) {
        gsap.fromTo(
            profilePanel,
            { y: 28, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.78,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: ".profile-grid",
                    start: "top 94%",
                    once: true
                }
            }
        );
    }

    const capCards = [...document.querySelectorAll(".capability-card")];
    if (capCards.length) {
        gsap.fromTo(
            capCards,
            { y: 22, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.66,
                stagger: 0.09,
                ease: "power3.out",
                onStart: () => {
                    capCards.forEach((card, idx) => {
                        timers.push(window.setTimeout(() => card.classList.add("is-lit"), idx * 120));
                    });
                },
                scrollTrigger: {
                    trigger: ".capability-grid",
                    start: "top 94%",
                    once: true
                }
            }
        );
    }

    // 4. Credentials strip progressive tier dot illumination
    const credItems = [...document.querySelectorAll(".credential-item")];
    if (credItems.length) {
        gsap.fromTo(
            credItems,
            { y: 14, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.5,
                stagger: 0.075,
                ease: "power2.out",
                onStart: () => {
                    credItems.forEach((item, idx) => {
                        timers.push(window.setTimeout(() => item.classList.add("is-lit"), idx * 85));
                    });
                },
                scrollTrigger: {
                    trigger: ".credentials-strip",
                    start: "top 97%",
                    once: true
                }
            }
        );
    }

    // 5. Open the two leaves outwards from the gold spine, reversible in both directions.
    const ledger = document.querySelector(".engagement-ledger");
    const columns = ledger.querySelectorAll(".engagement-column");
    columns.forEach(column => column.classList.add("is-lit"));
    const split = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: ledger, start: "top 96%", end: "top 56%", scrub: true }
    });
    split.from(".ledger-rule--mid", { scaleY: 0, duration: .45 }, 0)
        .from(".ledger-rule--top, .ledger-rule--bottom", { scaleX: 0, transformOrigin: "50% 50%", duration: .9 }, .1)
        .to(".ledger-gleam", { opacity: .95, duration: .1 }, .1)
        .to(".ledger-gleam", { xPercent: i => i ? 100 : -100, ease: "power1.out", duration: .9 }, .1)
        .to(".ledger-gleam", { opacity: 0, duration: .24 }, .76)
        .fromTo(columns, { clipPath: i => i ? "inset(0% 100% 0% 0%)" : "inset(0% 0% 0% 100%)" },
            { clipPath: "inset(0% 0% 0% 0%)", duration: .9, ease: "power1.out" }, .1);

    // 6. Projects chapter gentle depth entry (keeps 3D book transforms untouched)
    const projectsContainer = document.querySelector("#projects > .container");
    if (projectsContainer) {
        gsap.fromTo(
            projectsContainer,
            { y: 85, scale: .87, transformOrigin: "50% 0%" },
            {
                y: 0, scale: 1,
                ease: "none",
                scrollTrigger: {
                    trigger: "#projects",
                    start: "top 95%",
                    end: "top 46%",
                    scrub: true
                }
            }
        );
    }

    // 7. Life Section split editorial glide
    const lifePanel = document.querySelector(".life-panel");
    if (lifePanel) {
        const lifeCopy = lifePanel.querySelector(".life-copy");
        const lifeCards = [...lifePanel.querySelectorAll(".life-entry-card")];
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: lifePanel,
                start: "top 94%",
                once: true
            }
        });
        if (lifeCopy) {
            tl.fromTo(lifeCopy, { x: -18, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.68, ease: "power3.out" }, 0);
        }
        if (lifeCards.length) {
            tl.fromTo(
                lifeCards,
                { x: 20, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.6, stagger: 0.11, ease: "power3.out" },
                0.1
            );
        }
    }

    // 8. Contact finale social cascade
    const socialCards = [...document.querySelectorAll(".social-link-card")];
    if (socialCards.length) {
        gsap.fromTo(
            socialCards,
            { y: 16, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.48,
                stagger: 0.05,
                ease: "power2.out",
                scrollTrigger: {
                    trigger: ".social-link-grid",
                    start: "top 96%",
                    once: true
                }
            }
        );
    }

    const refreshFrame = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
        events.abort();
        cancelAnimationFrame(refreshFrame);
        timers.forEach((timer) => clearTimeout(timer));
    };
}

function initScrollFlow() {
    const desktop = matchMedia("(pointer:fine) and (min-width:769px)");
    const { gsap, ScrollTrigger } = window;
    let context = null;

    function markStaticLit() {
        document.querySelectorAll(".capability-card, .engagement-column, .credential-item").forEach((el) => {
            el.classList.add("is-lit");
        });
    }

    function syncMotion() {
        if (reducedMedia.matches || !desktop.matches || !gsap || !ScrollTrigger) {
            context?.revert();
            context = null;
            markStaticLit();
            return;
        }

        if (!context) {
            gsap.registerPlugin(ScrollTrigger);
            context = gsap.context(() => animateScrollFlow(gsap, ScrollTrigger));
        }
    }

    desktop.addEventListener("change", syncMotion);
    reducedMedia.addEventListener("change", syncMotion);
    syncMotion();
}

function bootScrollMotion() {
    bindTactileInteractions();

    mountSwordSailingToc([
        { selector: "#hero", label: "剑阁 · 序" },
        { selector: "#about", label: "能力矩阵" },
        { selector: "#engagement", label: "对外承接" },
        { selector: "#projects", label: "重点作品" },
        { selector: "#essays", label: "近期手记" },
        { selector: "#life", label: "生活切片" },
        { selector: "#contact", label: "联系" }
    ]);

    const run = () => initScrollFlow();
    if (window.gsap && window.ScrollTrigger) {
        requestAnimationFrame(run);
    } else {
        window.addEventListener("load", run, { once: true });
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootScrollMotion);
} else {
    bootScrollMotion();
}
