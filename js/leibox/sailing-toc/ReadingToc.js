/*!
 * Adapted from LeiBox sailing-toc, Vanilla SailingTocEngine.js
 * https://leibox.pantoria.cn/ai/components/sailing-toc.json
 * Design reference: Emir Ayaz https://x.com/emirayaz/status/2113414926911881647/video/1
 * Retain source notices and design-reference attribution. No blanket license assigned.
 * The bending route and spring follow document headings instead of the demo scroller.
 */
export function mountReadingToc(root) {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = matchMedia("(max-width: 1080px)");
    const toggle = document.querySelector(".toc-button");
    const links = root.querySelector(".reading-links");
    const buttons = [...links.querySelectorAll("a")];
    const sections = buttons.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1))));
    const route = links.querySelector("path");
    const marker = links.querySelector("circle");
    const events = new AbortController();
    const { signal } = events;
    let active = -1, target = 0, y = 0, velocity = 0, frame = 0, last = 0, scrollFrame = 0;

    function draw() {
        const h = links.scrollHeight;
        route.setAttribute("d", `M4 0V${y-16}C4 ${y-8} 13 ${y-8} 13 ${y}C13 ${y+8} 4 ${y+8} 4 ${y+16}V${h}`);
        marker.setAttribute("cx", 13);
        marker.setAttribute("cy", y);
    }
    function tick(now) {
        const dt = Math.min(.032, (now - (last || now)) / 1000);
        last = now;
        velocity += (180 * (target-y) - 24 * velocity) * dt;
        y += velocity * dt;
        if (media.matches || (Math.abs(target-y) < .1 && Math.abs(velocity) < .2)) {
            y = target;
            velocity = frame = last = 0;
        } else frame = requestAnimationFrame(tick);
        draw();
    }
    function select(index, snap) {
        active = index;
        buttons.forEach((button,i) => {
            if (i === active) button.setAttribute("aria-current","location");
            else button.removeAttribute("aria-current");
        });
        if (!root.offsetHeight) return;
        const current = buttons[active];
        target = current.offsetTop + current.offsetHeight/2;
        links.querySelector("svg").setAttribute("height", links.scrollHeight);
        if (target < root.scrollTop + 50 || target > root.scrollTop + root.clientHeight - 30) {
            root.scrollTop = target - root.clientHeight/2;
        }
        if (snap || media.matches) {
            y = target;
            velocity = 0;
            draw();
        } else if (!frame) frame = requestAnimationFrame(tick);
    }
    function pick(snap = false) {
        scrollFrame = 0;
        let next = 0;
        sections.forEach((section,i) => {
            if (section && section.getBoundingClientRect().top <= 125) next = i;
        });
        if (next !== active || snap) select(next, snap);
    }
    function expand(open) {
        toggle.setAttribute("aria-expanded", String(open));
        root.classList.toggle("expanded", open);
        if (open) pick(true);
    }
    toggle.addEventListener("click", () => expand(!root.classList.contains("expanded")), { signal });
    document.addEventListener("click", e => {
        if (!toggle.contains(e.target) && (!root.contains(e.target) || e.target.closest("a"))) expand(false);
    }, { signal });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && root.classList.contains("expanded")) {
            expand(false);
            toggle.focus();
        }
    }, { signal });
    narrow.addEventListener("change", () => expand(false), { signal });
    window.addEventListener("scroll", () => {
        if (!scrollFrame) scrollFrame = requestAnimationFrame(() => pick());
    }, { signal, passive:true });
    const observer = new ResizeObserver(() => pick(true));
    observer.observe(links);
    observer.observe(document.querySelector(".article-body"));
    pick(true);
    return () => {
        events.abort();
        observer.disconnect();
        cancelAnimationFrame(frame);
        cancelAnimationFrame(scrollFrame);
    };
}
