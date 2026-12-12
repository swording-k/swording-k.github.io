/* =========================================================================
 * Module B (v3): Editorial Scroll Choreography, Staged Illumination &
 * Tactile Spring Press Rebound + 7-Chapter Sword Trail TOC
 *   Hero 剑阁 -> 01 能力矩阵 -> 02 对外承接 -> 03 重点作品 -> 近期手记 -> 生活切片 -> 04 联系
 * ========================================================================= */

import { mountSwordSailingToc } from "./leibox/sailing-toc/SwordSailingToc.js";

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
            const contact = document.getElementById("contact");
            if (!contact) return;
            const navHeight = document.getElementById("nav")?.offsetHeight || 76;
            window.scrollTo({
                top: Math.max(0, contact.offsetTop - navHeight + 2),
                behavior: reducedMedia.matches ? "auto" : "smooth"
            });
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

    // 5. Independent Engagement Editorial Ledger (#engagement):
    //    Hairlines draw in (top -> mid spine -> bottom), then 01 & 02 columns illuminate sequentially
    const engagementSection = document.querySelector("#engagement");
    const engagementLedger = document.querySelector(".engagement-ledger");
    if (engagementSection && engagementLedger) {
        const topRule = engagementLedger.querySelector(".ledger-rule--top");
        const midRule = engagementLedger.querySelector(".ledger-rule--mid");
        const botRule = engagementLedger.querySelector(".ledger-rule--bottom");
        const columns = [...engagementLedger.querySelectorAll(".engagement-column")];
        const cta = engagementSection.querySelector(".engagement-cta");

        if (cta) {
            gsap.fromTo(
                cta,
                { y: 12, autoAlpha: 0 },
                {
                    y: 0,
                    autoAlpha: 1,
                    duration: 0.54,
                    ease: "power2.out",
                    scrollTrigger: {
                        trigger: engagementSection,
                        start: "top 98%",
                        once: true
                    }
                }
            );
        }

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: engagementLedger,
                start: "top 99%",
                once: true
            }
        });

        if (topRule) {
            tl.fromTo(topRule, { scaleX: 0 }, { scaleX: 1, duration: 0.68, ease: "power3.out" }, 0);
        }
        if (midRule) {
            tl.fromTo(midRule, { scaleY: 0 }, { scaleY: 1, duration: 0.64, ease: "power3.out" }, 0.1);
        }
        if (botRule) {
            tl.fromTo(botRule, { scaleX: 0 }, { scaleX: 1, duration: 0.68, ease: "power3.out" }, 0.16);
        }
        if (columns.length) {
            tl.fromTo(
                columns,
                { y: 18, autoAlpha: 0 },
                {
                    y: 0,
                    autoAlpha: 1,
                    duration: 0.6,
                    stagger: 0.12,
                    ease: "power3.out",
                    onStart: () => {
                        columns.forEach((col, idx) => {
                            timers.push(window.setTimeout(() => col.classList.add("is-lit"), 100 + idx * 160));
                        });
                    }
                },
                0.08
            );
        }
    }

    // 6. Projects chapter gentle depth entry (keeps 3D book transforms untouched)
    const projectsContainer = document.querySelector("#projects > .container");
    if (projectsContainer) {
        gsap.fromTo(
            projectsContainer,
            { y: 24 },
            {
                y: 0,
                ease: "none",
                scrollTrigger: {
                    trigger: "#projects",
                    start: "top 95%",
                    end: "top 46%",
                    scrub: 0.55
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
    const mobileReading = document.documentElement.classList.contains("mobile-reading");
    const { gsap, ScrollTrigger } = window;
    let context = null;

    function markStaticLit() {
        document.querySelectorAll(".capability-card, .engagement-column, .credential-item").forEach((el) => {
            el.classList.add("is-lit");
        });
    }

    function syncMotion() {
        if (reducedMedia.matches || mobileReading || !gsap || !ScrollTrigger) {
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
