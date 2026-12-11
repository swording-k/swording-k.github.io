/* =========================================================================
 * Module B: Whole-site Scroll Choreography + Sword Trail Chapter Navigation
 * Uses GSAP + ScrollTrigger (when available on desktop non-reduced-motion)
 * and mounts the LeiBox sailing-toc adaptation (SwordSailingToc).
 * ========================================================================= */

import { mountSwordSailingToc } from "./leibox/sailing-toc/SwordSailingToc.js";

const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

function initCounterElements() {
    const counters = [...document.querySelectorAll("[data-count-to]")];
    if (!counters.length) return;

    const mobileReading = document.documentElement.classList.contains("mobile-reading");
    const reduced = reducedMedia.matches;
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;

    const setFinal = (el) => {
        const target = Number(el.dataset.countTo || 0);
        const suffix = el.dataset.countSuffix || "";
        el.textContent = `${target}${suffix}`;
        el.closest(".telemetry-cell")?.classList.add("is-lit");
    };

    if (reduced || mobileReading || !gsap || !ScrollTrigger) {
        counters.forEach(setFinal);
        return;
    }

    const strip = document.querySelector(".ai-telemetry-grid");
    if (!strip) {
        counters.forEach(setFinal);
        return;
    }

    counters.forEach((el) => {
        const suffix = el.dataset.countSuffix || "";
        el.textContent = `0${suffix}`;
    });

    ScrollTrigger.create({
        trigger: strip,
        start: "top 86%",
        once: true,
        onEnter: () => {
            counters.forEach((el, idx) => {
                const target = Number(el.dataset.countTo || 0);
                const suffix = el.dataset.countSuffix || "";
                const cell = el.closest(".telemetry-cell");
                const proxy = { val: 0 };

                gsap.to(proxy, {
                    val: target,
                    duration: 1.05 + idx * 0.12,
                    delay: idx * 0.09,
                    ease: "power3.out",
                    onStart: () => cell?.classList.add("is-lit"),
                    onUpdate: () => {
                        el.textContent = `${Math.round(proxy.val)}${suffix}`;
                    },
                    onComplete: () => {
                        el.textContent = `${target}${suffix}`;
                    }
                });
            });
        }
    });
}

function initScrollChoreography() {
    const mobileReading = document.documentElement.classList.contains("mobile-reading");
    const reduced = reducedMedia.matches;
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;

    if (reduced || mobileReading || !gsap || !ScrollTrigger) {
        document.querySelectorAll(".credential-item, .telemetry-cell").forEach((el) => {
            el.classList.add("is-lit");
        });
        return;
    }

    gsap.registerPlugin(ScrollTrigger);

    // 1. Hairline metallic bridge sweep between Hero and following sections
    document.querySelectorAll(".section-bridge-line").forEach((line) => {
        gsap.fromTo(
            line,
            { scaleX: 0, opacity: 0.2 },
            {
                scaleX: 1,
                opacity: 1,
                ease: "none",
                scrollTrigger: {
                    trigger: line,
                    start: "top 92%",
                    end: "top 55%",
                    scrub: 0.65
                }
            }
        );
    });

    // 2. Layered typographic section headers (kicker -> title -> intro)
    document.querySelectorAll(".section-shell .section-header").forEach((header) => {
        const kicker = header.querySelector(".section-kicker");
        const title = header.querySelector(".section-title");
        const intro = header.querySelector(".section-intro");

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: header,
                start: "top 86%",
                once: true
            }
        });

        if (kicker) {
            tl.fromTo(kicker, { x: -16, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.52, ease: "power2.out" }, 0);
        }
        if (title) {
            tl.fromTo(title, { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.68, ease: "power3.out" }, 0.08);
        }
        if (intro) {
            tl.fromTo(intro, { y: 18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.62, ease: "power2.out" }, 0.18);
        }
    });

    // 3. AI Native Core Banner in Capability Matrix
    const aiBanner = document.querySelector(".ai-native-banner");
    if (aiBanner) {
        gsap.fromTo(
            aiBanner,
            { y: 34, autoAlpha: 0, scale: 0.985 },
            {
                y: 0,
                autoAlpha: 1,
                scale: 1,
                duration: 0.82,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: aiBanner,
                    start: "top 86%",
                    once: true
                }
            }
        );
    }

    // 4. Profile Panel + 2x2 Capability Matrix staggered diagonal wave
    const profilePanel = document.querySelector(".profile-panel");
    if (profilePanel) {
        gsap.fromTo(
            profilePanel,
            { x: -24, y: 24, autoAlpha: 0 },
            {
                x: 0,
                y: 0,
                autoAlpha: 1,
                duration: 0.82,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: profilePanel,
                    start: "top 85%",
                    once: true
                }
            }
        );
    }

    const capCards = [...document.querySelectorAll(".capability-card")];
    if (capCards.length) {
        gsap.fromTo(
            capCards,
            { y: 36, scale: 0.975, autoAlpha: 0 },
            {
                y: 0,
                scale: 1,
                autoAlpha: 1,
                duration: 0.76,
                stagger: 0.1,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: ".capability-grid",
                    start: "top 84%",
                    once: true
                }
            }
        );
    }

    // 5. Credentials strip progressive illumination
    const credItems = [...document.querySelectorAll(".credential-item")];
    if (credItems.length) {
        gsap.fromTo(
            credItems,
            { y: 18, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.56,
                stagger: 0.08,
                ease: "power2.out",
                onStart: () => {
                    credItems.forEach((item, idx) => {
                        window.setTimeout(() => item.classList.add("is-lit"), idx * 90);
                    });
                },
                scrollTrigger: {
                    trigger: ".credentials-strip",
                    start: "top 88%",
                    once: true
                }
            }
        );
    }

    // 6. Life Section split choreography
    const lifePanel = document.querySelector(".life-panel");
    if (lifePanel) {
        const lifeCopy = lifePanel.querySelector(".life-copy");
        const lifeCards = [...lifePanel.querySelectorAll(".life-entry-card")];
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: lifePanel,
                start: "top 84%",
                once: true
            }
        });
        if (lifeCopy) {
            tl.fromTo(lifeCopy, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.72, ease: "power3.out" }, 0);
        }
        if (lifeCards.length) {
            tl.fromTo(
                lifeCards,
                { x: 24, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.64, stagger: 0.11, ease: "power3.out" },
                0.12
            );
        }
    }

    // 7. Social link grid wave inside Contact
    const socialCards = [...document.querySelectorAll(".social-link-card")];
    if (socialCards.length) {
        gsap.fromTo(
            socialCards,
            { y: 20, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.52,
                stagger: 0.055,
                ease: "power2.out",
                scrollTrigger: {
                    trigger: ".social-link-grid",
                    start: "top 88%",
                    once: true
                }
            }
        );
    }

    requestAnimationFrame(() => ScrollTrigger.refresh());
}

function bootScrollMotion() {
    // Mount LeiBox sailing-toc sword chapter navigation
    mountSwordSailingToc([
        { selector: "#hero", label: "剑阁 · 序" },
        { selector: "#projects", label: "重点作品" },
        { selector: "#about", label: "能力矩阵" },
        { selector: "#life", label: "生活切片" },
        { selector: "#contact", label: "联系" }
    ]);

    // Wait one tick so main.js registers GSAP ScrollTrigger first
    const run = () => {
        initCounterElements();
        initScrollChoreography();
    };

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
