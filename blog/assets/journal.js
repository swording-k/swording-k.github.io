import { mountReadingToc } from "/js/leibox/sailing-toc/ReadingToc.js";

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const theme = document.querySelector(".theme");
function applyTheme(night) {
    root.dataset.theme = night ? "night" : "paper";
    theme.querySelector("span").textContent = night ? "昼读" : "夜读";
    theme.setAttribute("aria-pressed", String(night));
}
applyTheme(root.dataset.theme === "night");
function transition(change) {
    if (reduced.matches || !document.startViewTransition) return change();
    document.startViewTransition(change);
}
theme.addEventListener("click", () => transition(() => {
    applyTheme(root.dataset.theme !== "night");
    try { localStorage.setItem("killian:reading", root.dataset.theme); } catch {}
}));
window.addEventListener("pageshow", () => {
    try { applyTheme(localStorage.getItem("killian:reading") === "night"); } catch {}
});

const archive = document.querySelector(".archive");
if (archive) {
    const entries = archive.querySelector(".entries");
    const filters = archive.querySelectorAll("[data-filter]");
    const views = archive.querySelectorAll("[data-view]");
    const tag = archive.querySelector("select");
    const empty = archive.querySelector(".empty");
    let category = "";
    function update() {
        const filtered = Boolean(category || tag.value);
        let count = 0;
        for (const card of entries.children) {
            card.hidden = (card.hasAttribute("data-lead") && !filtered && entries.dataset.layout === "shelf")
                || (category && category !== card.dataset.category)
                || (tag.value && !card.dataset.tags.split(",").includes(tag.value));
            if (!card.hidden) count++;
        }
        empty.hidden = count !== 0;
        filters.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.filter === category)));
        views.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === entries.dataset.layout)));
        archive.querySelector(".result-count").textContent = filtered ? `筛选结果 · ${count} 篇` : "";
        window.ScrollTrigger?.refresh();
    }
    filters.forEach(b => b.addEventListener("click", () => transition(() => {
        category = b.dataset.filter;
        update();
    })));
    views.forEach(b => b.addEventListener("click", () => transition(() => {
        entries.dataset.layout = b.dataset.view;
        update();
    })));
    tag.addEventListener("change", () => transition(update));
    empty.querySelector("button").addEventListener("click", () => transition(() => {
        category = tag.value = "";
        update();
    }));
    update();
}

const toc = document.querySelector(".reading-toc");
if (toc) {
    const destroy = mountReadingToc(toc);
    window.addEventListener("pagehide", event => { if (!event.persisted) destroy(); });
}
document.querySelector(".bookmark")?.addEventListener("click", () => {
    document.querySelector(".engage-quote-btn")?.click();
});

const viewer = document.querySelector(".viewer");
function preview(src, caption) {
    const image = viewer.querySelector("img");
    image.src = src;
    image.alt = caption;
    viewer.querySelector("p").textContent = caption;
    viewer.showModal();
}
viewer.addEventListener("click", () => viewer.close());
document.querySelectorAll("[data-qr]").forEach(button => {
    button.addEventListener("click", () => preview(button.dataset.qr, button.dataset.handle + " · 微信扫码关注"));
});
for (const img of document.querySelectorAll(".article-body img")) {
    if (img.closest("a, button")) continue;
    const caption = img.closest("figure")?.querySelector("figcaption")?.textContent || img.alt;
    img.tabIndex = 0;
    img.setAttribute("role","button");
    img.setAttribute("aria-label", "查看大图 " + caption);
    img.addEventListener("click", () => {
        if (img.complete && img.naturalWidth) preview(img.currentSrc, caption);
    });
    img.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            img.click();
        }
    });
}
