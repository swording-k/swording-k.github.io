(function () {
    "use strict";

    const nav = document.getElementById("nav");
    const navToggle = document.getElementById("navToggle");
    const mobileMenu = document.getElementById("mobileMenu");
    const mobileMenuLinks = document.querySelectorAll(".mobile-menu-link");
    const scrollProgress = document.getElementById("scrollProgress");
    const heroStage = document.querySelector(".hero-stage");
    const mobileReading = document.documentElement.classList.contains("mobile-reading");
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cinematicTargets = [...document.querySelectorAll(".section-shell, .featured-project, .showcase-rail, .contact-panel")];
    const hasGsap = Boolean(window.gsap && window.ScrollTrigger);
    let ticking = false;

    function setNavState() {
        if (!nav) return;
        nav.classList.toggle("scrolled", window.scrollY > 28);
    }

    function setScrollProgress() {
        if (!scrollProgress) return;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const progress = max > 0 ? window.scrollY / max : 0;
        scrollProgress.style.transform = `scaleX(${Math.min(Math.max(progress, 0), 1)})`;
    }

    function setHeroParallax() {
        if (!heroStage || mobileReading || prefersReducedMotion || hasGsap) return;
        const progress = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1);
        heroStage.style.setProperty("--stage-lift", `${progress * -28}px`);
        heroStage.style.setProperty("--stage-fade", `${1 - progress * 0.42}`);
    }

    function initCinematicScroll() {
        if (mobileReading || prefersReducedMotion || hasGsap) return;

        const viewportCenter = window.innerHeight * 0.52;
        cinematicTargets.forEach((target) => {
            const rect = target.getBoundingClientRect();
            const targetCenter = rect.top + rect.height * 0.5;
            const distance = (targetCenter - viewportCenter) / Math.max(window.innerHeight, 1);
            const clamped = Math.max(-1, Math.min(1, distance));
            const presence = 1 - Math.min(1, Math.abs(clamped));

            target.style.setProperty("--cinema-y", `${(clamped * -28).toFixed(2)}px`);
            target.style.setProperty("--cinema-scale", `${(0.985 + presence * 0.015).toFixed(4)}`);
            target.style.setProperty("--cinema-presence", presence.toFixed(3));
        });
    }

    function initScrollProgress() {
        function update() {
            ticking = false;
            setNavState();
            setScrollProgress();
            setHeroParallax();
            initCinematicScroll();
        }

        update();
        window.addEventListener("scroll", () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(update);
        }, { passive: true });
    }

    function openMenu() {
        mobileMenu?.classList.add("active");
        navToggle?.classList.add("active");
        navToggle?.setAttribute("aria-expanded", "true");
        document.body.style.overflow = "hidden";
    }

    function closeMenu() {
        mobileMenu?.classList.remove("active");
        navToggle?.classList.remove("active");
        navToggle?.setAttribute("aria-expanded", "false");
        document.body.style.overflow = "";
    }

    function toggleMenu() {
        if (mobileMenu?.classList.contains("active")) {
            closeMenu();
        } else {
            openMenu();
        }
    }

    function initSmoothScroll() {
        document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
            anchor.addEventListener("click", (event) => {
                const targetId = anchor.getAttribute("href");
                if (!targetId || targetId === "#") return;

                const target = document.querySelector(targetId);
                if (!target) return;

                event.preventDefault();
                closeMenu();

                const navHeight = nav?.offsetHeight || 0;
                const top = targetId === "#hero" ? 0 : target.getBoundingClientRect().top + window.scrollY - navHeight + 1;

                const request = new CustomEvent("hall-navigate", { detail: top, cancelable: true });
                if (!window.dispatchEvent(request)) return;
                window.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
            });
        });
    }

    function initReveal() {
        if (hasGsap && !prefersReducedMotion) return;

        const revealItems = document.querySelectorAll(".reveal");

        if (mobileReading || prefersReducedMotion || !("IntersectionObserver" in window)) {
            revealItems.forEach((item) => item.classList.add("visible"));
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("visible");
                observer.unobserve(entry.target);
            });
        }, {
            root: null,
            rootMargin: "0px 0px -12% 0px",
            threshold: 0.14
        });

        revealItems.forEach((item, index) => {
            item.style.transitionDelay = `${Math.min(index % 4, 3) * 55}ms`;
            observer.observe(item);
        });
    }

    function splitMotionText(selector) {
        document.querySelectorAll(selector).forEach((element) => {
            if (element.dataset.splitReady === "true") return;
            const text = element.textContent || "";
            element.setAttribute("aria-label", text);
            element.textContent = "";
            [...text].forEach((char) => {
                const span = document.createElement("span");
                span.className = "motion-char";
                span.setAttribute("aria-hidden", "true");
                span.textContent = char === " " ? "\u00a0" : char;
                element.appendChild(span);
            });
            element.dataset.splitReady = "true";
        });
    }

    function initGsapMotion() {
        if (!hasGsap) return false;

        const gsap = window.gsap;
        const ScrollTrigger = window.ScrollTrigger;
        gsap.registerPlugin(ScrollTrigger);
        document.body.classList.add("gsap-motion");

        if (prefersReducedMotion) {
            gsap.set(".reveal", { y: 0, clearProps: "transform" });
            return true;
        }

        gsap.defaults({ ease: "power3.out" });
        // The hall uses a single compositor-driven entrance from the first paint.
        // Do not rebuild its text or compete with the scroll camera's transforms.
        if (!document.documentElement.classList.contains('sword-hall-home')) {
        splitMotionText(".hero-name-main, .hero-roman");
        const heroTimeline = gsap.timeline({ defaults: { duration: 0.78, ease: "expo.out" } });
        heroTimeline
            .fromTo(".hero .eyebrow", { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1 })
            .fromTo(".hero-edition span", { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.54, stagger: 0.06 }, "-=0.42")
            .fromTo(".hero-name-main .motion-char", { yPercent: 100, rotateX: -54, autoAlpha: 0 }, { yPercent: 0, rotateX: 0, autoAlpha: 1, duration: 0.88, stagger: 0.07 }, "-=0.32")
            .fromTo(".hero-alias", { y: -14, scale: 0.9, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.62 }, "-=0.52")
            .fromTo(".hero-roman .motion-char", { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.56, stagger: 0.022 }, "-=0.5")
            .fromTo(".hero-name-note", { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1 }, "-=0.38")
            .fromTo(".hero-signal-row span", { y: 18, scale: 0.94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, stagger: 0.055 }, "-=0.42")
            .fromTo(".hero-subtitle", { y: 32, autoAlpha: 0 }, { y: 0, autoAlpha: 1 }, "-=0.42")
            .fromTo(".hero-actions .button", { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.08 }, "-=0.34")
            .fromTo(".hero-metrics > div", { y: 30, rotateX: 8, autoAlpha: 0 }, { y: 0, rotateX: 0, autoAlpha: 1, stagger: 0.08 }, "-=0.3")
            .fromTo(".hero-stage", { x: 58, scale: 0.88, rotateY: -9, autoAlpha: 0 }, { x: 0, scale: 1, rotateY: 0, autoAlpha: 1, duration: 1.12 }, "-=1.2")
            .fromTo(".blade-orbit", { scale: 0.62, rotateZ: -58, autoAlpha: 0 }, { scale: 1, rotateZ: -10, autoAlpha: 1, duration: 1.14 }, "-=0.72")
            .fromTo(".kunwu-sword-photo", { y: 36, scale: 0.9, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 1.08 }, "-=0.98")
            .fromTo(".artifact-label, .hero-artifact .console-row, .stage-caption", { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.62, stagger: 0.06 }, "-=0.52")
            .fromTo(".stage-timeline span", { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.1 }, "-=0.48");

        gsap.to(".stage-timeline span", {
            autoAlpha: 0.38,
            yoyo: true,
            repeat: -1,
            duration: 1.4,
            stagger: 0.22,
            ease: "sine.inOut"
        });
        }

        // Layered section-header / capability / life choreography is owned by js/sword-scroll-motion.js.

        gsap.fromTo(".featured-project",
            { y: 88, scale: 0.94, autoAlpha: 0 },
            {
                y: 0,
                scale: 1,
                autoAlpha: 1,
                duration: 1.05,
                ease: "expo.out",
                scrollTrigger: {
                    trigger: ".featured-project",
                    start: "top 78%",
                    toggleActions: "play none none none"
                }
            }
        );

        gsap.fromTo(".launch-strip span",
            { y: 24, autoAlpha: 0 },
            {
                y: 0,
                autoAlpha: 1,
                duration: 0.68,
                stagger: 0.08,
                scrollTrigger: {
                    trigger: ".launch-strip",
                    start: "top 84%",
                    toggleActions: "play none none none"
                }
            }
        );

        ScrollTrigger.batch(".project-ledger span", {
            start: "top 84%",
            once: true,
            onEnter: (items) => {
                gsap.fromTo(items,
                    { y: 24 },
                    { y: 0, duration: 0.58, stagger: 0.055, ease: "power2.out" }
                );
            }
        });

        gsap.to(".featured-visual img", {
            y: -42,
            scale: 1.12,
            rotate: -3,
            ease: "none",
            scrollTrigger: {
                trigger: ".featured-project",
                start: "top bottom",
                end: "bottom top",
                scrub: 1
            }
        });

        gsap.to(".fit-stage-glow", {
            scale: 1.22,
            rotate: 40,
            ease: "none",
            scrollTrigger: {
                trigger: ".featured-project",
                start: "top bottom",
                end: "bottom top",
                scrub: 1
            }
        });

        ScrollTrigger.batch(".project-detail-grid > div, .project-notes span", {
            start: "top 86%",
            once: true,
            onEnter: (elements) => {
                gsap.fromTo(elements,
                    { y: 20 },
                    { y: 0, duration: 0.58, stagger: 0.04, ease: "power2.out" }
                );
            }
        });

        ScrollTrigger.batch(".project-card", {
            start: "top 82%",
            once: true,
            onEnter: (cards) => {
                gsap.fromTo(cards,
                    { y: 62, rotateX: 7, scale: 0.965 },
                    { y: 0, rotateX: 0, scale: 1, duration: 0.92, stagger: 0.12 }
                );
            }
        });

        gsap.to(".showcase-rail", {
            y: -34,
            ease: "none",
            scrollTrigger: {
                trigger: ".projects",
                start: "top bottom",
                end: "bottom top",
                scrub: 1.1
            }
        });

        gsap.fromTo(".contact-panel",
            { y: 64, scale: 0.97 },
            {
                y: 0,
                scale: 1,
                duration: 0.92,
                scrollTrigger: {
                    trigger: ".contact-panel",
                    start: "top 82%",
                    toggleActions: "play none none none"
                }
            }
        );

        gsap.fromTo(".contact-link",
            { x: 24 },
            {
                x: 0,
                duration: 0.62,
                stagger: 0.06,
                scrollTrigger: {
                    trigger: ".contact-stack",
                    start: "top 82%",
                    toggleActions: "play none none none"
                }
            }
        );

        const refreshScrollTriggers = () => {
            ScrollTrigger.refresh(true);
            ScrollTrigger.update();
        };
        requestAnimationFrame(refreshScrollTriggers);
        window.addEventListener("load", refreshScrollTriggers, { once: true });
        return true;
    }

    function initActiveNav() {
        const sections = [...document.querySelectorAll("main > section[id]")];
        const links = [...document.querySelectorAll(".nav-link")];
        if (!sections.length || !links.length) return;

        function updateActiveLink() {
            const currentY = window.scrollY + (nav?.offsetHeight || 0) + 120;
            const orderedSections = [...sections].sort((a, b) => a.offsetTop - b.offsetTop);
            let currentId = orderedSections[0].id;

            orderedSections.forEach((section) => {
                if (currentY >= section.offsetTop) currentId = section.id;
            });

            links.forEach((link) => {
                link.classList.toggle("active", link.getAttribute("href") === (currentId === "essays" ? "/blog/" : `#${currentId}`));
            });
        }

        updateActiveLink();
        window.addEventListener("scroll", updateActiveLink, { passive: true });
    }

    function initMagneticButtons() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        document.querySelectorAll(".magnetic").forEach((item) => {
            item.addEventListener("mousemove", (event) => {
                const rect = item.getBoundingClientRect();
                const x = (event.clientX - rect.left - rect.width / 2) * 0.1;
                const y = (event.clientY - rect.top - rect.height / 2) * 0.12;
                item.style.setProperty("--x", `${x}px`);
                item.style.setProperty("--y", `${y}px`);
            });

            item.addEventListener("mouseleave", () => {
                item.style.setProperty("--x", "0px");
                item.style.setProperty("--y", "0px");
            });
        });
    }

    function initCardTilt() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        document.querySelectorAll(".project-card").forEach((card) => {
            card.addEventListener("mousemove", (event) => {
                const rect = card.getBoundingClientRect();
                const x = event.clientX - rect.left;
                const y = event.clientY - rect.top;
                const rx = ((y / rect.height) - 0.5) * -4.5;
                const ry = ((x / rect.width) - 0.5) * 5;

                card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
                card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
                card.style.setProperty("--mx", `${((x / rect.width) * 100).toFixed(1)}%`);
                card.style.setProperty("--my", `${((y / rect.height) * 100).toFixed(1)}%`);
            });

            card.addEventListener("mouseleave", () => {
                card.style.setProperty("--rx", "0deg");
                card.style.setProperty("--ry", "0deg");
                card.style.setProperty("--mx", "50%");
                card.style.setProperty("--my", "50%");
            });
        });
    }

    function initCursorAura() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        const aura = document.createElement("div");
        aura.className = "cursor-aura";
        document.body.appendChild(aura);

        let targetX = -200;
        let targetY = -200;
        let currentX = targetX;
        let currentY = targetY;
        let visible = false;

        document.addEventListener("mousemove", (event) => {
            targetX = event.clientX;
            targetY = event.clientY;
            if (!visible) {
                visible = true;
                aura.style.opacity = "1";
            }
        });

        document.addEventListener("mouseleave", () => {
            visible = false;
            aura.style.opacity = "0";
        });

        function render() {
            currentX += (targetX - currentX) * 0.12;
            currentY += (targetY - currentY) * 0.12;
            aura.style.left = `${currentX}px`;
            aura.style.top = `${currentY}px`;
            requestAnimationFrame(render);
        }

        render();
    }

    function initBladeStage() {
        const stage = document.querySelector(".blade-stage");
        const blade = stage?.querySelector(".blade-object");
        if (!stage || !blade) return;

        let targetY = -8;
        let targetX = -6;
        let currentY = targetY;
        let currentX = targetX;
        let lastX = 0;
        let lastY = 0;
        let dragging = false;

        function clamp(value, min, max) {
            return Math.min(Math.max(value, min), max);
        }

        function setBladeTransform() {
            stage.style.setProperty("--blade-rotate", `${currentY.toFixed(2)}deg`);
            stage.style.setProperty("--blade-tilt", `${currentX.toFixed(2)}deg`);
        }

        function render(now) {
            if (!prefersReducedMotion && !dragging && !stage.matches(":hover")) {
                targetY = -8 + Math.sin(now * 0.00045) * 2.6;
                targetX = -6 + Math.cos(now * 0.00038) * 1.4;
            }

            currentY += (targetY - currentY) * 0.1;
            currentX += (targetX - currentX) * 0.1;
            setBladeTransform();
            requestAnimationFrame(render);
        }

        stage.addEventListener("pointerdown", (event) => {
            if (event.button !== undefined && event.button !== 0) return;
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
            stage.classList.add("has-interacted");
            stage.classList.add("is-dragging");
            stage.setPointerCapture?.(event.pointerId);
        });

        stage.addEventListener("pointermove", (event) => {
            const rect = stage.getBoundingClientRect();
            const pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            const pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;

            if (!dragging) {
                targetY = clamp(pointerX * 12, -16, 16);
                targetX = clamp(-6 - pointerY * 4.5, -13, 5);
                stage.classList.add("has-interacted");
                return;
            }

            const dx = event.clientX - lastX;
            const dy = event.clientY - lastY;
            targetY = clamp(targetY + dx * 0.16, -24, 24);
            targetX = clamp(targetX - dy * 0.08, -14, 8);
            lastX = event.clientX;
            lastY = event.clientY;
            event.preventDefault();
        });

        stage.addEventListener("pointerleave", () => {
            if (dragging) return;
            targetY = -8;
            targetX = -6;
        });

        function releaseBlade(event) {
            if (!dragging) return;
            dragging = false;
            stage.classList.remove("is-dragging");
            if (event?.pointerId !== undefined) stage.releasePointerCapture?.(event.pointerId);
        }

        stage.addEventListener("pointerup", releaseBlade);
        stage.addEventListener("pointercancel", releaseBlade);
        stage.addEventListener("lostpointercapture", releaseBlade);

        setBladeTransform();
        requestAnimationFrame(render);
    }

    function initKeyboard() {
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                closeImageLightbox();
                closeMenu();
            }
        });
    }

    function imageNameFromSrc(src) {
        try {
            const url = new URL(src, window.location.href);
            const name = url.pathname.split("/").filter(Boolean).pop();
            return name || "image";
        } catch (_) {
            return "image";
        }
    }

    function setCopyButtonState(button, label, copied = false) {
        if (!button) return;
        button.textContent = label;
        button.classList.toggle("is-copied", copied);
    }

    function canvasToPngBlob(canvas) {
        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error("Unable to export canvas"));
                }
            }, "image/png");
        });
    }

    async function normalizeClipboardImage(blob) {
        if (blob.type === "image/png") return blob;
        if (!window.createImageBitmap) return blob;

        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        bitmap.close?.();
        return canvasToPngBlob(canvas);
    }

    function closeImageLightbox() {
        const lightbox = document.getElementById("imageLightbox");
        if (!lightbox?.classList.contains("is-open")) return;

        lightbox.classList.remove("is-open");
        lightbox.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
    }

    /* =============================================
       Advanced Dynamic Interactions
       ============================================= */

    // --- Sword Aura Mist ---
    function initSwordAuraMist() {
        if (prefersReducedMotion) return;

        if (document.querySelector(".sword-aura-mist")) return;

        const layer = document.createElement("div");
        layer.className = "sword-aura-mist";
        layer.setAttribute("aria-hidden", "true");

        const veils = [
            "sword-aura-mist__veil sword-aura-mist__veil--gold",
            "sword-aura-mist__veil sword-aura-mist__veil--cyan",
            "sword-aura-mist__veil sword-aura-mist__veil--smoke"
        ];

        veils.forEach((className) => {
            const veil = document.createElement("span");
            veil.className = className;
            layer.appendChild(veil);
        });

        document.body.prepend(layer);
    }

    // --- Typewriter Effect ---
    function initTypewriter() {
        const subtitle = document.querySelector(".hero-subtitle span");
        if (!subtitle) return;

        const fullText = subtitle.textContent || "";
        subtitle.textContent = "";

        const cursor = document.createElement("span");
        cursor.className = "typewriter-cursor";
        cursor.setAttribute("aria-hidden", "true");
        subtitle.parentNode.appendChild(cursor);

        let charIndex = 0;
        const baseSpeed = 72;
        const variation = () => baseSpeed + Math.random() * 50;

        function type() {
            if (charIndex < fullText.length) {
                subtitle.textContent += fullText[charIndex];
                charIndex++;
                setTimeout(type, variation());
            } else {
                // Keep cursor blinking, then fade after a while
                setTimeout(() => {
                    cursor.style.transition = "opacity 1.2s ease";
                    cursor.style.opacity = "0";
                }, 3000);
            }
        }

        // Start typing after hero animation settles
        setTimeout(type, 1800);
    }

    // --- Mouse Trail Particles ---
    function initMouseTrail() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        const colors = [
            "rgba(199, 165, 109, 0.4)",
            "rgba(143, 210, 227, 0.3)",
            "rgba(255, 255, 255, 0.2)"
        ];

        let lastTime = 0;
        const throttle = 40;

        document.addEventListener("mousemove", (e) => {
            const now = Date.now();
            if (now - lastTime < throttle) return;
            lastTime = now;

            const trail = document.createElement("div");
            trail.className = "mouse-trail";
            const size = Math.random() * 8 + 4;
            trail.style.width = `${size}px`;
            trail.style.height = `${size}px`;
            trail.style.left = `${e.clientX - size / 2}px`;
            trail.style.top = `${e.clientY - size / 2}px`;
            trail.style.background = colors[Math.floor(Math.random() * colors.length)];

            document.body.appendChild(trail);

            trail.addEventListener("animationend", () => trail.remove());
            // Safety cleanup
            setTimeout(() => trail.remove(), 900);
        });
    }

    // --- Scroll-driven Accent Shift ---
    function initScrollAccentShift() {
        if (prefersReducedMotion) return;

        function updateAccent() {
            const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
            if (maxScroll <= 0) return;
            const progress = window.scrollY / maxScroll;
            // Subtle hue shift from gold (0) to slightly warmer (8deg)
            const shift = progress * 8;
            document.documentElement.style.setProperty("--accent-shift", `${shift.toFixed(1)}deg`);
        }

        window.addEventListener("scroll", updateAccent, { passive: true });
        updateAccent();
    }

    // --- Card Glare Elements ---
    function initCardGlare() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        document.querySelectorAll(".project-card").forEach((card) => {
            if (card.querySelector(".card-glare")) return;

            const glare = document.createElement("div");
            glare.className = "card-glare";
            glare.setAttribute("aria-hidden", "true");
            card.appendChild(glare);
        });
    }

    // --- Hero Title Gleam ---
    function initHeroGleam() {
        if (prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) return;

        const heroLayout = document.querySelector(".hero-layout");
        if (!heroLayout) return;

        heroLayout.addEventListener("mousemove", (e) => {
            const rect = heroLayout.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            heroLayout.style.setProperty("--gleam-x", `${x}%`);
            heroLayout.style.setProperty("--gleam-y", `${y}%`);
        });
    }

    // --- Section Scroll Enter Effect ---
    function initSectionEnterFX() {
        if (prefersReducedMotion) return;

        const sections = document.querySelectorAll(".section-shell");
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-entering");
                    setTimeout(() => entry.target.classList.remove("is-entering"), 600);
                }
            });
        }, { threshold: 0.15 });

        sections.forEach((s) => observer.observe(s));
    }

    // --- Three-Weapon Hero Armory ---
    async function initWeaponArmory() {
        const armory = document.querySelector(".weapon-armory");
        const options = [...document.querySelectorAll(".armory-weapon")];
        const eyebrow = document.getElementById("armoryEyebrow");
        const name = document.getElementById("armoryName");
        const description = document.getElementById("armoryDescription");
        if (!armory || options.length !== 3 || !eyebrow || !name || !description) return;

        try {
            const [stateModule, dataModule] = await Promise.all([
                import("./weapon-armory-state.mjs"),
                import("./weapon-armory-data.mjs")
            ]);
            const { resolveDrag, resolveStoredWeapon, STORAGE_KEY } = stateModule;
            const { getWeapon } = dataModule;
            // The exhibit order is independent of the legacy asset catalog and saved IDs.
            const controls = document.querySelector(".armory-switch");
            const picks = [...controls.querySelectorAll("[data-pick]")];
            const adjacent = (step) => {
                const index = picks.findIndex(button => button.dataset.pick === selectedId);
                return picks[(index + step + picks.length) % picks.length].dataset.pick;
            };
            const storageKey = STORAGE_KEY || "baojian:selected-weapon";
            let selectedId;

            try {
                selectedId = resolveStoredWeapon(window.localStorage.getItem(storageKey));
            } catch (_) {
                selectedId = resolveStoredWeapon(null);
            }

            function persistSelection() {
                try {
                    window.localStorage.setItem(storageKey, selectedId);
                } catch (_) {
                    // Private browsing and locked-down storage keep the in-memory selection.
                }
            }

            function renderSelection({ persist = true, announce = true } = {}) {
                const selectedWeapon = getWeapon(selectedId);
                const nextId = adjacent(1);
                options.forEach((option) => {
                    const id = option.dataset.weaponId;
                    const slot = id === selectedId ? "center" : id === nextId ? "right" : "left";
                    option.dataset.slot = slot;
                    option.setAttribute("aria-selected", String(slot === "center"));
                    option.dataset.cursorLabel = slot === "center" ? "DRAG / SWITCH" : "切换至" + option.ariaLabel;
                });
                picks.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.pick === selectedId)));

                const second = selectedId === "wado-ichimonji";
                eyebrow.textContent = second ? "SHUSUI / 02" : selectedWeapon.eyebrow.replace("/ 02", "/ 03");
                name.textContent = second ? "秋水" : selectedWeapon.name;
                description.textContent = second
                    ? "索隆的秋水以黑刃闻名。图中这把白柄长刀是和道一文字，承载着他与古伊娜的约定。"
                    : selectedWeapon.description;
                document.documentElement.dataset.selectedWeapon = selectedWeapon.id;
                if (persist) persistSelection();
                if (announce) {
                    window.dispatchEvent(new CustomEvent("weaponchange", {
                        detail: { weapon: selectedWeapon }
                    }));
                }
            }

            function selectWeapon(nextId) {
                const resolved = resolveStoredWeapon(nextId);
                if (resolved === selectedId) return;
                selectedId = resolved;
                renderSelection();
            }

            let pointerId = null;
            let startX = 0;
            let startTime = 0;
            let dragDistance = 0;
            let moved = false;

            armory.addEventListener("pointerdown", (event) => {
                if (event.button !== undefined && event.button !== 0) return;
                if (pointerId !== null || !event.isPrimary) return;
                pointerId = event.pointerId;
                moved = false;
                startX = event.clientX;
                startTime = performance.now();
                dragDistance = 0;
                // Capture on the original button so a tap still dispatches its native click.
                event.target.setPointerCapture(pointerId);
            });

            armory.addEventListener("pointermove", (event) => {
                if (event.pointerId !== pointerId) return;
                dragDistance = event.clientX - startX;
                if (!moved && Math.abs(dragDistance) <= 5) return;
                moved = true;
                armory.classList.add("is-dragging");
                armory.style.setProperty("--armory-drag", `${dragDistance * 0.42}px`);
            });

            function settleDrag(event) {
                if (event.pointerId !== pointerId) return;
                pointerId = null;
                if (!moved) return;
                armory.classList.remove("is-dragging");
                const elapsed = Math.max(performance.now() - startTime, 1);
                const direction = resolveDrag({
                    distance: dragDistance,
                    width: armory.offsetWidth,
                    velocity: dragDistance / elapsed
                });
                if (event.type === "pointerup" && direction) selectWeapon(adjacent(direction));

                if (window.gsap && !prefersReducedMotion) {
                    window.gsap.to(armory, {
                        "--armory-drag": "0px",
                        duration: 0.42,
                        ease: "power3.out",
                        overwrite: "auto"
                    });
                } else {
                    armory.style.setProperty("--armory-drag", "0px");
                }
                dragDistance = 0;
            }

            armory.addEventListener("pointerup", settleDrag);
            armory.addEventListener("pointercancel", settleDrag);
            armory.addEventListener("lostpointercapture", settleDrag);

            options.forEach((option) => {
                option.addEventListener("click", (event) => {
                    if (event.detail && moved) return;
                    selectWeapon(option.dataset.weaponId);
                });
            });

            controls.addEventListener("click", (event) => {
                const button = event.target.closest("button");
                if (button) selectWeapon(button.dataset.pick || adjacent(Number(button.dataset.step)));
            });

            document.addEventListener("keydown", (event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
                if (event.target !== document.body && !heroStage.contains(event.target)) return;
                if (document.getElementById("about").getBoundingClientRect().top < innerHeight * .86) return;
                event.preventDefault();
                selectWeapon(adjacent(event.key === "ArrowRight" ? 1 : -1));
            });

            renderSelection({ persist: false });
        } catch (error) {
            console.warn("[weapon-armory] 武器库模块加载失败，已保留默认狼首长剑：", error);
        }
    }

    // --- Global Sword Cinematic Background ---
    async function initGlobalSwordCinematic() {
        if (!hasGsap) return;

        const stage = document.querySelector(".global-sword-stage");
        const camera = stage?.querySelector(".sword-camera");
        const sword = stage?.querySelector('[data-sword-role="background"]');
        const flight = stage?.querySelector(".sword-flight");
        const reflection = stage?.querySelector(".sword-reflection");
        const glint = reflection?.firstElementChild;
        const armory = document.querySelector(".weapon-armory");
        const hero = document.getElementById("hero");
        const about = document.getElementById("about");
        const contact = document.getElementById("contact");
        const heroArtifact = document.querySelector(".hero-artifact");
        if (!stage || !camera || !sword || !flight || !glint || !armory || !hero || !about || !contact || !heroArtifact) return;

        let pendingWeapon = null;
        let applyWeaponSelection = null;
        const handleWeaponChange = (event) => {
            if (!event.detail?.weapon) return;
            pendingWeapon = event.detail.weapon;
            applyWeaponSelection?.(pendingWeapon);
        };
        window.addEventListener("weaponchange", handleWeaponChange);

        try {
            const {
                interpolateCameraStops,
                interpolateHandoffCamera
            } = await import("./sword-integration-camera.mjs");
            const { getWeapon } = await import("./weapon-armory-data.mjs");
            const gsap = window.gsap;
            const ScrollTrigger = window.ScrollTrigger;
            gsap.registerPlugin(ScrollTrigger);

            const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
            const lerp = (from, to, progress) => from + ((to - from) * progress);
            const sectionSelectors = ["#about", "#engagement", "#projects", "#essays", ".life-section", "#contact"];
            let selectedWeapon = pendingWeapon || getWeapon(
                document.documentElement.dataset.selectedWeapon
                    || armory.querySelector('[data-slot="center"]')?.dataset.weaponId
            );

            applyWeaponSelection = (weapon) => {
                selectedWeapon = getWeapon(weapon?.id);
                sword.src = selectedWeapon.image;
                sword.dataset.weaponId = selectedWeapon.id;
                reflection.style.maskImage = `url("${selectedWeapon.image}")`;
            };
            applyWeaponSelection(selectedWeapon);

            function buildSwordSectionStops() {
                const sections = sectionSelectors
                    .map((selector) => document.querySelector(selector))
                    .filter(Boolean)
                    .sort((a, b) => a.offsetTop - b.offsetTop);
                const startY = sections[0]?.offsetTop ?? about.offsetTop;
                const endY = Math.max(contact.offsetTop + contact.offsetHeight - window.innerHeight, startY + 1);
                const range = endY - startY;
                const cameraProgress = [0, 0.21, 0.38, 0.62, 0.74, 0.88];
                const stops = sections.map((section, index) => ({
                    scrollProgress: clamp((section.offsetTop - startY) / range, 0, 1),
                    cameraProgress: cameraProgress[index]
                }));
                stops.push({ scrollProgress: 1, cameraProgress: 1 });
                return stops;
            }

            function mapSwordSectionProgress(progress, stops) {
                const clamped = clamp(progress, 0, 1);
                const upperIndex = stops.findIndex((stop) => stop.scrollProgress >= clamped);
                if (upperIndex <= 0) return stops[0].cameraProgress;
                const lower = stops[upperIndex - 1];
                const upper = stops[upperIndex];
                const span = Math.max(upper.scrollProgress - lower.scrollProgress, 0.0001);
                return lerp(
                    lower.cameraProgress,
                    upper.cameraProgress,
                    (clamped - lower.scrollProgress) / span
                );
            }
            const heroChrome = heroArtifact.querySelectorAll(
                ".armory-readout, .armory-switch"
            );

            const applyStoryCamera = (progress, motionScale, xBias) => {
                const cam = interpolateCameraStops(selectedWeapon.cameraStops, progress);
                if (progress <= 0) return;
                gsap.set(flight, {
                    rotationX: 0, rotationY: 0,
                    xPercent: (cam.xPercent * motionScale) + xBias,
                    yPercent: cam.yPercent * motionScale,
                    scale: 1 + ((cam.scale - 1) * motionScale),
                    rotation: cam.rotation * motionScale,
                    opacity: cam.opacity,
                    force3D: true
                });
            };

            const mm = gsap.matchMedia();
            mm.add({
                desktop: "(min-width: 769px) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
                mobile: "(min-width: 769px) and (max-width: 1024px)"
            }, (context) => {
                if (!context.conditions.desktop) return;
                const isMobile = context.conditions.mobile;
                const motionScale = isMobile ? 0.72 : 1;
                const xBias = isMobile ? 8 : 0;
                const handoffState = { progress: 0 };
                const storyState = { progress: 0 };
                let sectionStops = buildSwordSectionStops();
                const storyStart = sectionSelectors
                    .map((selector) => document.querySelector(selector))
                    .filter(Boolean)
                    .sort((a, b) => a.offsetTop - b.offsetTop)[0] || about;

                // Read layout only on refresh. Transforms on the pinned hero must not
                // change the starting point when scrolling backwards or resizing.
                let origin;
                function measureOrigin() {
                    let x = armory.offsetWidth / 2;
                    let y = armory.offsetHeight / 2;
                    for (let el = armory; el && el !== hero; el = el.offsetParent) {
                        x += el.offsetLeft;
                        y += el.offsetTop;
                    }
                    origin = {
                        x: 100 * (x - innerWidth / 2) / flight.offsetWidth,
                        y: 100 * (y + innerHeight - hero.offsetHeight) / flight.offsetHeight - 50,
                        scale: Math.min(armory.offsetHeight, armory.offsetWidth * .44 * 2.12) / flight.offsetHeight
                    };
                }
                measureOrigin();
                gsap.set(flight, { transformPerspective: 1600, force3D: true });
                const smooth = value => {
                    const t = clamp(value, 0, 1);
                    return t * t * (3 - 2 * t);
                };
                const updateHandoff = () => {
                    const progress = clamp(handoffState.progress, 0, 1);
                    const reveal = smooth(progress / .09);
                    const push = smooth((progress - .055) / .49);
                    const settle = smooth((progress - .54) / .46);
                    const depth = push * (1 - settle);
                    const first = selectedWeapon.cameraStops[0].camera;
                    const handoffPose = isMobile ? {
                        xPercent: first.xPercent * motionScale + xBias,
                        yPercent: first.yPercent * motionScale,
                        scale: lerp(1, first.scale, motionScale),
                        rotation: first.rotation * motionScale
                    } : interpolateHandoffCamera(progress, selectedWeapon.cameraStops);
                    const bronze = selectedWeapon.id === "goujian";
                    // The bronze exhibit is point-up. Track its lower grip instead.
                    const focus = bronze ? -.59 : .105;
                    const x = lerp(origin.x, 0, push);
                    const y = lerp(origin.y, focus * 100, push);
                    const scale = lerp(origin.scale, isMobile ? 1.18 : 1.46, push);
                    stage.style.setProperty("--sword-handoff", progress.toFixed(4));
                    stage.style.opacity = reveal;
                    armory.style.opacity = 1 - reveal;
                    const inactive = progress >= .09;
                    if (heroArtifact.inert !== inactive) heroArtifact.inert = inactive;
                    heroChrome.forEach(el => { el.style.opacity = 1 - smooth(progress / .18); });
                    glint.style.transform = `translate3d(0,${(bronze ? 1 : -1) * (72 - 113 * progress)}%,0)`;
                    reflection.style.opacity = depth;
                    gsap.set(flight, {
                        xPercent: lerp(x, handoffPose.xPercent, settle),
                        yPercent: lerp(y, handoffPose.yPercent, settle),
                        scale: lerp(scale, handoffPose.scale, settle),
                        rotation: -9 * depth + handoffPose.rotation * settle,
                        rotationY: 24 * depth,
                        rotationX: (bronze ? 12 : -12) * depth,
                        opacity: lerp(1, first.opacity, settle)
                    });
                };

                const handoffTween = gsap.to(handoffState, {
                    progress: 1,
                    ease: "none",
                    onUpdate: updateHandoff,
                    scrollTrigger: {
                        id: "sword-handoff",
                        trigger: hero,
                        start: () => about.offsetTop - innerHeight,
                        end: () => about.offsetTop,
                        scrub: true,
                        onRefresh: () => {
                            measureOrigin();
                            updateHandoff();
                            applyStoryCamera(mapSwordSectionProgress(storyState.progress, sectionStops), motionScale, xBias);
                        },
                        invalidateOnRefresh: true
                    }
                });

                const storyTween = gsap.to(storyState, {
                    progress: 1,
                    ease: "none",
                    onUpdate: () => applyStoryCamera(
                        mapSwordSectionProgress(storyState.progress, sectionStops),
                        motionScale,
                        xBias
                    ),
                    scrollTrigger: {
                        id: "sword-story-camera",
                        trigger: storyStart,
                        start: "top top",
                        endTrigger: contact,
                        end: "bottom bottom",
                        scrub: true,
                        onRefresh: () => {
                            sectionStops = buildSwordSectionStops();
                        },
                        invalidateOnRefresh: true
                    }
                });

                let pointerTween;
                const handlePointer = (event) => {
                    const x = (event.clientX / window.innerWidth) - 0.5;
                    const y = (event.clientY / window.innerHeight) - 0.5;
                    pointerTween?.kill();
                    pointerTween = gsap.to(camera, {
                        x: x * 14,
                        y: y * 10,
                        rotationY: x * 1.8,
                        rotationX: y * -1.2,
                        transformPerspective: 1100,
                        duration: 0.78,
                        ease: "power3.out",
                        overwrite: "auto"
                    });
                };

                if (!isMobile && window.matchMedia("(pointer: fine)").matches) {
                    window.addEventListener("pointermove", handlePointer, { passive: true });
                }

                updateHandoff();
                applyStoryCamera(mapSwordSectionProgress(storyState.progress, sectionStops), motionScale, xBias);

                return () => {
                    handoffTween.kill();
                    storyTween.kill();
                    pointerTween?.kill();
                    window.removeEventListener("pointermove", handlePointer);
                    heroArtifact.inert = false;
                    gsap.set([...heroChrome, armory, stage, flight, camera, glint], { clearProps: "all" });
                };
            });
        } catch (error) {
            console.warn("[sword-cinematic] 镜头模块加载失败，已保留静态展台：", error);
        }
    }

    async function copyImageToClipboard(src, button, fallbackLink) {
        setCopyButtonState(button, "复制中...");

        try {
            if (!navigator.clipboard || !window.ClipboardItem) {
                throw new Error("Clipboard image copy is not supported");
            }

            const response = await fetch(src);
            const blob = await response.blob();
            const clipboardBlob = await normalizeClipboardImage(blob);
            await navigator.clipboard.write([
                new ClipboardItem({ [clipboardBlob.type || "image/png"]: clipboardBlob })
            ]);
            setCopyButtonState(button, "已复制", true);
            window.setTimeout(() => setCopyButtonState(button, "复制图片"), 1400);
        } catch (_) {
            setCopyButtonState(button, "打开原图后复制");
            fallbackLink?.click();
            window.setTimeout(() => setCopyButtonState(button, "复制图片"), 1800);
        }
    }

    function initImageLightbox() {
        const lightbox = document.getElementById("imageLightbox");
        const image = document.getElementById("lightboxImage");
        const title = document.getElementById("lightboxTitle");
        const openLink = document.getElementById("lightboxOpen");
        const downloadLink = document.getElementById("lightboxDownload");
        const copyButton = document.getElementById("lightboxCopy");
        if (!lightbox || !image || !title || !openLink || !downloadLink || !copyButton) return;

        function openImageLightbox(sourceImage) {
            const src = sourceImage.dataset.lightboxSrc || sourceImage.currentSrc || sourceImage.src;
            const imageTitle = sourceImage.dataset.lightboxTitle || sourceImage.alt || "图片";
            image.src = src;
            image.alt = sourceImage.dataset.lightboxAlt || sourceImage.alt || imageTitle;
            title.textContent = imageTitle;
            openLink.href = src;
            downloadLink.href = src;
            downloadLink.download = imageNameFromSrc(src);
            setCopyButtonState(copyButton, "复制图片");
            lightbox.classList.add("is-open");
            lightbox.setAttribute("aria-hidden", "false");
            document.body.style.overflow = "hidden";
        }

        document.querySelectorAll("[data-lightbox-image], [data-lightbox-src]").forEach((item) => {
            item.setAttribute("tabindex", "0");
            item.setAttribute("role", "button");
            if (!item.getAttribute("aria-label")) {
                item.setAttribute("aria-label", `放大查看${item.dataset.lightboxTitle || item.alt || "图片"}`);
            }
            item.addEventListener("click", (event) => {
                event.preventDefault();
                openImageLightbox(item);
            });
            item.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                openImageLightbox(item);
            });
        });

        lightbox.querySelectorAll("[data-lightbox-close]").forEach((button) => {
            button.addEventListener("click", closeImageLightbox);
        });

        copyButton.addEventListener("click", () => {
            copyImageToClipboard(image.src, copyButton, openLink);
        });
    }

    function initFootprint() {
        const el = document.getElementById("footprint");
        const countEl = document.getElementById("footprintCount");
        const labelEl = document.getElementById("footprintLabel");
        const suffixEl = document.getElementById("footprintSuffix");
        if (!el || !countEl || !labelEl || !suffixEl) return;

        const cacheKey = "killian_visit_count";
        let lastCount = null;
        // Storage can be unavailable in private or restricted browser contexts.
        try {
            const stored = window.localStorage.getItem(cacheKey);
            const value = stored === null ? NaN : Number(stored);
            if (Number.isSafeInteger(value) && value >= 0) lastCount = value;
        } catch (_) {}

        function render(count, stale = false) {
            labelEl.textContent = stale ? "上次记录的累计访客：" : "累计访客：";
            countEl.textContent = count.toLocaleString("zh-CN");
            suffixEl.textContent = " 位";
        }
        function unavailable() {
            if (lastCount !== null) {
                render(lastCount, true);
            } else {
                labelEl.textContent = "累计访客：";
                countEl.textContent = "暂时无法获取";
                suffixEl.textContent = "";
            }
        }
        el.hidden = false;
        if (lastCount !== null) render(lastCount, true);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const hostname = window.location.hostname;
        let visitEndpoint = null;
        if (hostname === "killian.com.cn" || hostname === "www.killian.com.cn") {
            visitEndpoint = "https://api.killian.com.cn/api/visit";
        } else if (
            hostname === "api.killian.com.cn" ||
            ((hostname === "localhost" || hostname === "127.0.0.1") && window.location.port === "3000")
        ) {
            visitEndpoint = "/api/visit";
        }
        if (!visitEndpoint) {
            clearTimeout(timer);
            unavailable();
            return;
        }
        // Do not retry an incrementing endpoint automatically after a timeout.
        fetch(visitEndpoint, {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data || data.persisted !== true || !Number.isSafeInteger(data.count) || data.count < 0) {
                    unavailable();
                    return;
                }
                lastCount = data.count;
                render(lastCount);
                try { window.localStorage.setItem(cacheKey, String(lastCount)); } catch (_) {}
            })
            .catch(unavailable)
            .finally(() => clearTimeout(timer));
    }

    function init() {
        // 优先保证「活数据」功能（访客数）一定跑起来，
        // 它不依赖动画库，放在最前避免被后面的初始化异常阻断
        initFootprint();

        // 视觉 / 动画增强：用 try 包一层，单点失败只降级该项，不拖垮整页
        try {
            initScrollProgress();
            initSmoothScroll();
            const gsapReady = initGsapMotion();
            if (!gsapReady) initReveal();
            initActiveNav();
            initMagneticButtons();
            initCardTilt();
            // initCursorAura removed — conflicts with sword-qi trail
            // Pointer wake is an independent on-demand canvas module.
            if (!mobileReading) initBladeStage();
            initImageLightbox();
            initKeyboard();

            // Advanced Interactions
            if (!document.documentElement.classList.contains('sword-hall-home')) {initSwordAuraMist();initTypewriter();}
            // initMouseTrail removed — conflicts with sword-qi trail
            if (!mobileReading) initScrollAccentShift();
            initCardGlare();
            if (!document.documentElement.classList.contains('sword-hall-home')) initHeroGleam();
            if (!document.documentElement.classList.contains('sword-hall-home')) initSectionEnterFX();
            initWeaponArmory();
            initGlobalSwordCinematic();
        } catch (e) {
            console.warn("[init] 非核心初始化异常，已降级：", e);
        }

        navToggle?.addEventListener("click", toggleMenu);
        mobileMenuLinks.forEach((link) => link.addEventListener("click", closeMenu));
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
