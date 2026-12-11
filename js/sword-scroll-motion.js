/* =========================================================================
 * Module B (Upgraded): Whole-Site Narrative Scroll Flow + Sword Trail TOC
 * True visual chapter progression:
 *   Hero 剑阁 -> 01 能力矩阵 -> 02 重点作品 -> 生活切片 -> 03 联系
 * Built with GSAP + ScrollTrigger without competing with Hero entrance or
 * the 3D portfolio book / 3-weapon armory transforms.
 * ========================================================================= */

import { mountSwordSailingToc } from "./leibox/sailing-toc/SwordSailingToc.js";

const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

function animateScrollFlow(gsap, ScrollTrigger) {
    const credentialTimers = [];

    // 1. Continuous scrubbed chapter-bridge axis lines drawing as each chapter opens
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
                    start: "top 94%",
                    end: "top 48%",
                    scrub: 0.55
                }
            }
        );
    });

    // 2. Hero -> Capability Matrix smooth depth transition
    const aboutContainer = document.querySelector("#about > .container");
    if (aboutContainer) {
        gsap.fromTo(
            aboutContainer,
            { y: 36 },
            {
                y: 0,
                ease: "none",
                scrollTrigger: {
                    trigger: "#about",
                    start: "top 96%",
                    end: "top 42%",
                    scrub: 0.6
                }
            }
        );
    }

    // 3. Editorial typographic chapter headers (kicker -> title clip-rise -> intro)
    document.querySelectorAll(".section-shell .section-header").forEach((header) => {
        const kicker = header.querySelector(".section-kicker");
        const title = header.querySelector(".section-title");
        const intro = header.querySelector(".section-intro");

        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: header,
                start: "top 95%",
                once: true
            }
        });

        if (kicker) {
            tl.fromTo(
                kicker,
                { x: -18, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.52, ease: "power2.out" },
                0
            );
        }
        if (title) {
            tl.fromTo(
                title,
                { y: 30, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.74, ease: "power3.out" },
                0.08
            );
        }
        if (intro) {
            tl.fromTo(
                intro,
                { y: 20, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.64, ease: "power2.out" },
                0.18
            );
        }
    });

    // 4. Capability Matrix: Profile panel entrance + staggered 4 capability cards + subtle column parallax
    const profilePanel = document.querySelector(".profile-panel");
    if (profilePanel) {
        gsap.fromTo(
            profilePanel,
            { y: 34, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.84,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: ".profile-grid",
                    start: "top 95%",
                    once: true
                }
            }
        );
    }

    const capCards = [...document.querySelectorAll(".capability-card")];
    if (capCards.length) {
        gsap.fromTo(
            capCards,
            { y: 40, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.78,
                stagger: 0.1,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: ".capability-grid",
                    start: "top 95%",
                    once: true
                }
            }
        );

        // Subtle opposite-column depth parallax while scrolling through capability matrix (desktop only)
        if (window.matchMedia("(min-width: 1081px)").matches) {
            const evenCards = capCards.filter((_, i) => i % 2 === 1);
            gsap.fromTo(
                evenCards,
                { yPercent: 4 },
                {
                    yPercent: -3,
                    ease: "none",
                    scrollTrigger: {
                        trigger: ".capability-grid",
                        start: "top bottom",
                        end: "bottom top",
                        scrub: 0.8
                    }
                }
            );
        }
    }

    // 5. Restrained Engagement / Service Strip entrance (Capability -> Service culmination)
    const serviceStrip = document.querySelector(".service-strip");
    if (serviceStrip) {
        const serviceCards = [...serviceStrip.querySelectorAll(".service-card")];
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: serviceStrip,
                start: "top 97%",
                once: true
            }
        });
        tl.fromTo(
            serviceStrip,
            { y: 32, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.74, ease: "power3.out" },
            0
        );
        if (serviceCards.length) {
            tl.fromTo(
                serviceCards,
                { y: 18, autoAlpha: 0 },
                { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.12, ease: "power2.out" },
                0.14
            );
        }
    }

    // 6. Credentials strip progressive illumination
    const credItems = [...document.querySelectorAll(".credential-item")];
    if (credItems.length) {
        gsap.fromTo(
            credItems,
            { y: 16, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.54,
                stagger: 0.08,
                ease: "power2.out",
                onStart: () => {
                    credItems.forEach((item, idx) => {
                        credentialTimers.push(window.setTimeout(() => item.classList.add("is-lit"), idx * 85));
                    });
                },
                scrollTrigger: {
                    trigger: ".credentials-strip",
                    start: "top 98%",
                    once: true
                }
            }
        );
    }

    // 7. Projects section smooth chapter entry (leaves 3D book canvas transforms untouched)
    const projectsContainer = document.querySelector("#projects > .container");
    if (projectsContainer) {
        gsap.fromTo(
            projectsContainer,
            { y: 26 },
            {
                y: 0,
                ease: "none",
                scrollTrigger: {
                    trigger: "#projects",
                    start: "top 95%",
                    end: "top 45%",
                    scrub: 0.6
                }
            }
        );
    }

    // 8. Life Section split horizontal depth glide
    const lifePanel = document.querySelector(".life-panel");
    if (lifePanel) {
        const lifeCopy = lifePanel.querySelector(".life-copy");
        const lifeCards = [...lifePanel.querySelectorAll(".life-entry-card")];
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: lifePanel,
                start: "top 95%",
                once: true
            }
        });
        if (lifeCopy) {
            tl.fromTo(lifeCopy, { x: -20, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.72, ease: "power3.out" }, 0);
        }
        if (lifeCards.length) {
            tl.fromTo(
                lifeCards,
                { x: 24, autoAlpha: 0 },
                { x: 0, autoAlpha: 1, duration: 0.64, stagger: 0.12, ease: "power3.out" },
                0.1
            );
        }
    }

    // 9. Contact finale social cascade
    const socialCards = [...document.querySelectorAll(".social-link-card")];
    if (socialCards.length) {
        gsap.fromTo(
            socialCards,
            { y: 18, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.52,
                stagger: 0.055,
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
        cancelAnimationFrame(refreshFrame);
        credentialTimers.forEach((timer) => clearTimeout(timer));
    };
}

function initScrollFlow() {
    const mobileReading = document.documentElement.classList.contains("mobile-reading");
    const { gsap, ScrollTrigger } = window;
    let context = null;

    function syncMotion() {
        if (reducedMedia.matches || mobileReading || !gsap || !ScrollTrigger) {
            context?.revert();
            context = null;
            document.querySelectorAll(".credential-item").forEach((el) => el.classList.add("is-lit"));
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
    mountSwordSailingToc([
        { selector: "#hero", label: "剑阁 · 序" },
        { selector: "#about", label: "能力矩阵" },
        { selector: "#projects", label: "重点作品" },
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
