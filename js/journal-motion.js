// Native scrolling stays in charge of touch, keyboard, history and dialogs.
function startMotion() {
    const { gsap, ScrollTrigger, Lenis } = window;
    if (!gsap || !ScrollTrigger) return;
    gsap.registerPlugin(ScrollTrigger);
    // ScrollTrigger temporarily seeks to zero while rebuilding its media contexts.
    // Preserve the reader's position when re-enabling motion or changing pointer mode.
    let previousY;
    gsap.addEventListener("matchMediaInit", () => { previousY = window.scrollY; });
    gsap.addEventListener("matchMedia", () => {
        if (previousY && !window.scrollY) window.scrollTo({ top: previousY, behavior: "instant" });
    });
    const motion = gsap.matchMedia();
    motion.add("(pointer:fine) and (min-width: 769px) and (prefers-reduced-motion:no-preference)", () => {
        if (!Lenis) return;
        const scroll = new Lenis({
            lerp: 0.14,
            prevent: node => node.matches?.("dialog, .quote-modal-backdrop, .quote-chips, .reading-toc, .epic-catalog, .epic-details, .lightbox, [data-lenis-prevent]"),
            virtualScroll: () => !document.querySelector("dialog[open], .quote-modal-backdrop, .lightbox.active")
        });
        const tick = seconds => scroll.raf(seconds * 1000);
        // Keep directory clicks and wheel input on one cancellable scroll animation.
        const navigate = event => {
            event.preventDefault();
            scroll.scrollTo(event.detail, { duration: .68, easing: t => 1 - (1 - t) ** 4 });
        };
        window.addEventListener("hall-navigate", navigate);
        scroll.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
        return () => {
            gsap.ticker.remove(tick);
            window.removeEventListener("hall-navigate", navigate);
            scroll.destroy();
        };
    });
    motion.add("(prefers-reduced-motion:no-preference)", () => {
        for (const frame of document.querySelectorAll(".plate")) {
            const img = frame.querySelector("img");
            gsap.fromTo(img, { yPercent:-4, scale:1.11 }, {
                yPercent:4, scale:1.14, ease:"none",
                scrollTrigger:{ trigger:frame, start:"top bottom", end:"bottom top", scrub:0.36 }
            });
        }
        const moving = (item, trigger, y, extra={}) => {
            if (!document.querySelector(item)) return;
            gsap.to(item, {
                y, ...extra, ease:"none",
                scrollTrigger:{ trigger, start:"top top", end:"bottom top", scrub:0.45 }
            });
        };
        moving(".mast-copy", ".mast", -18);
        moving(".landscape", ".mast", 46);
        moving(".article-heading", ".article-head", -22);
        for (const block of document.querySelectorAll(".post-copy, .article-heading, .mast-copy")) {
            gsap.from(block.children, {
                y:16, opacity:0, stagger:.055, duration:.65, ease:"power3.out", clearProps:"opacity,transform",
                scrollTrigger:{ trigger:block, start:"top 98%", once:true }
            });
        }
        for (const image of document.querySelectorAll(".article-body img")) {
            gsap.fromTo(image, {y:-5}, {y:5, ease:"none",
                scrollTrigger:{trigger:image.parentElement, start:"top bottom", end:"bottom top", scrub:true}
            });
        }
        const resize = new ResizeObserver(() => ScrollTrigger.refresh());
        resize.observe(document.querySelector("main"));
        return () => resize.disconnect();
    });
}
if (window.ScrollTrigger && (window.Lenis || !document.querySelector("#hero"))) startMotion();
else window.addEventListener("load", startMotion, { once:true });
