// Native scrolling stays in charge of touch, keyboard, history and dialogs.
function startMotion() {
    const { gsap, ScrollTrigger, Lenis } = window;
    if (!gsap || !ScrollTrigger) return;
    gsap.registerPlugin(ScrollTrigger);
    const motion = gsap.matchMedia();
    motion.add("(pointer:fine) and (min-width: 900px) and (prefers-reduced-motion:no-preference)", () => {
        if (!Lenis) return;
        const scroll = new Lenis({
            lerp: 0.14,
            prevent: node => node.matches?.("dialog, .quote-modal-backdrop, .quote-chips, .reading-toc, .epic-catalog, .epic-details, .lightbox, [data-lenis-prevent]"),
            virtualScroll: () => !document.querySelector("dialog[open], .quote-modal-backdrop, .lightbox.active")
        });
        const tick = seconds => scroll.raf(seconds * 1000);
        scroll.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
        return () => {
            gsap.ticker.remove(tick);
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
        moving(".light-dust", "#hero", -118, { x:32 });
        moving(".meridian img", "#hero", 45, { rotation:42, scale:1.28 });
        moving(".mast-copy", ".mast", -18);
        moving(".landscape", ".mast", 46);
        moving(".article-heading", ".article-head", -22);
        for (const block of document.querySelectorAll(".essay-strip, .post-copy, .article-heading, .mast-copy")) {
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
    motion.add("(min-width: 1000px) and (prefers-reduced-motion:no-preference)", () => {
        for (const [target, shift] of [[".capability-grid",36], [".engagement-ledger",48], [".essay-strip",32]]) {
            const el = document.querySelector(target);
            if (!el) continue;
            gsap.fromTo(el, { y:shift }, { y:-shift, ease:"none",
                scrollTrigger:{trigger:el.parentElement, start:"top bottom", end:"bottom top", scrub:.5}
            });
        }
    });
}
if (window.ScrollTrigger && (window.Lenis || !document.querySelector("#hero"))) startMotion();
else window.addEventListener("load", startMotion, { once:true });
