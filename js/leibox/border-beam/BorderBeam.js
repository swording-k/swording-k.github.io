/*!
 * Source: LeiBox (https://leibox.pantoria.cn/ai/components/border-beam.json) — border-beam, vanilla adaptation.
 * Upstream: border-beam@1.4.1 · Jakub Antalik · https://libraries.dev/beam
 * https://github.com/Jakubantalik/Libraries.dev/tree/main/packages/border-beam
 *
 * MIT License
 * Copyright (c) 2026 Jakub Antalik
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 */

export const MAX_ACTIVE_BEAMS = 4;

const activeBeams = new Set();

/**
 * Attach a LeiBox Border Beam to an existing DOM element.
 * Enforces a global cap (MAX_ACTIVE_BEAMS = 4) and automatically pauses
 * animation via IntersectionObserver when offscreen or hidden.
 */
export function mountBorderBeam(target, options = {}) {
    if (!target || !(target instanceof HTMLElement)) {
        return { destroy() {}, update() {} };
    }

    if (activeBeams.size >= MAX_ACTIVE_BEAMS && !target.dataset.beamMounted) {
        return { destroy() {}, update() {} };
    }

    const config = {
        variant: options.variant || "kunwu",
        size: options.size || "md",
        duration: options.duration || (options.size === "sm" ? 4.2 : 5.8),
        strength: options.strength ?? 0.9,
        active: options.active !== false
    };

    target.classList.add("lb-beam-host");
    target.dataset.beamMounted = "true";
    target.dataset.beamVariant = config.variant;
    target.dataset.beamSize = config.size;
    target.style.setProperty("--lb-beam-duration", `${config.duration}s`);
    target.style.setProperty("--lb-beam-strength", String(config.strength));

    const ring = document.createElement("span");
    ring.className = "lb-beam-ring";
    ring.setAttribute("aria-hidden", "true");

    const halo = document.createElement("span");
    halo.className = "lb-beam-halo";
    halo.setAttribute("aria-hidden", "true");

    target.append(halo, ring);

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = true;
    let enabled = config.active;

    const syncPause = () => {
        const paused = !enabled || !inView || document.hidden || media.matches;
        target.dataset.beamPaused = String(paused);
    };

    const io = "IntersectionObserver" in window
        ? new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            syncPause();
        }, { threshold: 0.02 })
        : null;

    io?.observe(target);
    const onVis = () => syncPause();
    document.addEventListener("visibilitychange", onVis);
    media.addEventListener("change", onVis);

    const controller = {
        element: target,
        update(next = {}) {
            if (next.variant) target.dataset.beamVariant = next.variant;
            if (next.size) target.dataset.beamSize = next.size;
            if (typeof next.duration === "number") {
                target.style.setProperty("--lb-beam-duration", `${next.duration}s`);
            }
            if (typeof next.strength === "number") {
                target.style.setProperty("--lb-beam-strength", String(next.strength));
            }
            if (typeof next.active === "boolean") {
                enabled = next.active;
            }
            syncPause();
        },
        destroy() {
            io?.disconnect();
            document.removeEventListener("visibilitychange", onVis);
            media.removeEventListener("change", onVis);
            ring.remove();
            halo.remove();
            target.classList.remove("lb-beam-host");
            delete target.dataset.beamMounted;
            delete target.dataset.beamVariant;
            delete target.dataset.beamSize;
            delete target.dataset.beamPaused;
            activeBeams.delete(controller);
        }
    };

    activeBeams.add(controller);
    syncPause();
    return controller;
}

export function getActiveBeamCount() {
    return activeBeams.size;
}
