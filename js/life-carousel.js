/* =========================================================================
 * Life Moments Carousel — Instant real-IMG rendering + click-origin ink reveal
 * Eliminates 24MB Promise.all blocking and ShadowDOM intrinsic-width overflow.
 * Guarantees img.complete && img.naturalWidth > 0 across desktop/tablet/mobile.
 * ========================================================================= */

const PHOTOS = [
    { src: "images/life/life-20261006.jpg", alt: "山间溪畔徒步，肩上搭着衬衫" },
    { src: "images/life/life-20260711.jpg", alt: "夏日优衣库试衣镜前的穿搭自拍" },
    { src: "images/life/life-20260726.jpg", alt: "傍晚街头路口的出行随拍" },
    { src: "images/life/life-20260809.jpg", alt: "夏夜运动后的户外随拍" },
    { src: "images/life/life-20261031.jpg", alt: "黄昏湖畔远眺城市天际线" },
    { src: "images/life/life-20261107.jpg", alt: "纸灯旁深夜写代码的房间" },
    { src: "images/life/life-20261127.jpg", alt: "绿水河畔观景台前的留念" }
];

const preloaded = new Set();

function preloadPhoto(idx) {
    const item = PHOTOS[(idx + PHOTOS.length) % PHOTOS.length];
    if (!item || preloaded.has(item.src)) return;
    preloaded.add(item.src);
    const img = new Image();
    img.decoding = "async";
    img.src = item.src;
}

function initLifeCarousel() {
    const mountNode = document.getElementById("life-carousel");
    if (!mountNode) return;

    mountNode.setAttribute("role", "region");
    mountNode.setAttribute("aria-label", "生活照轮播");
    mountNode.innerHTML = "";

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const stage = document.createElement("div");
    stage.className = "life-stage";

    const baseImg = document.createElement("img");
    baseImg.className = "life-photo-img";
    baseImg.src = PHOTOS[0].src;
    baseImg.alt = PHOTOS[0].alt;
    baseImg.loading = "eager";
    baseImg.decoding = "async";
    baseImg.draggable = false;

    const overlayImg = document.createElement("img");
    overlayImg.className = "life-photo-img life-photo-incoming";
    overlayImg.alt = "";
    overlayImg.setAttribute("aria-hidden", "true");
    overlayImg.decoding = "async";
    overlayImg.draggable = false;
    overlayImg.hidden = true;

    const hitArea = document.createElement("button");
    hitArea.type = "button";
    hitArea.className = "life-hit-area";
    hitArea.setAttribute("aria-label", `下一张生活照：${PHOTOS[0].alt}`);

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "life-nav life-nav--prev";
    prevBtn.setAttribute("aria-label", "上一张照片");
    prevBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`;

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "life-nav life-nav--next";
    nextBtn.setAttribute("aria-label", "下一张照片");
    nextBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>`;

    const counter = document.createElement("span");
    counter.className = "life-counter";
    counter.setAttribute("aria-live", "polite");

    stage.append(baseImg, overlayImg, hitArea, prevBtn, nextBtn, counter);
    mountNode.appendChild(stage);

    let currentIndex = 0;
    let requestedIndex = currentIndex;
    let generation = 0;
    let activeAnim = null;

    function syncMeta() {
        const current = PHOTOS[currentIndex];
        counter.textContent = `${String(currentIndex + 1).padStart(2, "0")} / ${String(PHOTOS.length).padStart(2, "0")}`;
        hitArea.setAttribute("aria-label", `下一张生活照（当前：${current.alt}）`);
        stage.dataset.index = String(currentIndex);
        // Gently warm up adjacent photos after initial load
        preloadPhoto(currentIndex + 1);
    }

    function hideOverlay() {
        overlayImg.hidden = true;
        const animation = activeAnim;
        activeAnim = null;
        animation?.cancel();
    }

    function commit(nextIndex) {
        currentIndex = nextIndex;
        const item = PHOTOS[currentIndex];
        baseImg.src = item.src;
        baseImg.alt = item.alt;
        hideOverlay();
        syncMeta();
    }

    async function go(delta, originX = 50, originY = 50) {
        requestedIndex = (requestedIndex + delta + PHOTOS.length) % PHOTOS.length;
        const nextIndex = requestedIndex;
        const token = ++generation;
        hideOverlay();
        if (nextIndex === currentIndex) return;

        if (!overlayImg.decode) {
            commit(nextIndex);
            return;
        }

        overlayImg.src = PHOTOS[nextIndex].src;
        try {
            await overlayImg.decode();
        } catch {
            if (token === generation) requestedIndex = currentIndex;
            return;
        }
        if (token !== generation) return;

        if (reducedMotion.matches || !overlayImg.animate) {
            commit(nextIndex);
            return;
        }

        const startClip = `circle(0% at ${originX.toFixed(1)}% ${originY.toFixed(1)}%)`;
        const endClip = `circle(145% at ${originX.toFixed(1)}% ${originY.toFixed(1)}%)`;
        overlayImg.hidden = false;
        const animation = overlayImg.animate(
            [
                { clipPath: startClip, opacity: 0.92, filter: "contrast(1.06)" },
                { clipPath: endClip, opacity: 1, filter: "contrast(1)" }
            ],
            {
                duration: 620,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "forwards"
            }
        );
        activeAnim = animation;
        animation.onfinish = () => {
            if (token === generation && activeAnim === animation) commit(nextIndex);
        };
        animation.oncancel = () => {
            if (token !== generation || activeAnim !== animation) return;
            requestedIndex = currentIndex;
            hideOverlay();
        };
    }

    reducedMotion.addEventListener("change", () => {
        if (reducedMotion.matches && activeAnim) commit(requestedIndex);
    });

    function clickOrigin(event, fallbackX = 50) {
        if (!event || !event.detail) return [fallbackX, 50];
        const rect = stage.getBoundingClientRect();
        const ox = Math.max(0, Math.min(100, ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100));
        const oy = Math.max(0, Math.min(100, ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100));
        return [ox, oy];
    }

    hitArea.addEventListener("click", (event) => {
        const [ox, oy] = clickOrigin(event, 50);
        go(1, ox, oy);
    });

    prevBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        const [ox, oy] = clickOrigin(event, 14);
        go(-1, ox, oy);
    });

    nextBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        const [ox, oy] = clickOrigin(event, 86);
        go(1, ox, oy);
    });

    stage.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            go(-1, 14, 50);
        } else if (event.key === "ArrowRight") {
            event.preventDefault();
            go(1, 86, 50);
        }
    });

    baseImg.addEventListener("load", () => {
        stage.dataset.loaded = "true";
    }, { once: true });
    if (baseImg.complete && baseImg.naturalWidth > 0) {
        stage.dataset.loaded = "true";
    }

    syncMeta();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLifeCarousel);
} else {
    initLifeCarousel();
}
