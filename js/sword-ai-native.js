/* =========================================================================
 * Restrained LeiBox BorderBeam Accents (<= 3 active, offscreen IO paused)
 * Preserves dark-gold (--gold) & cold-cyan (--cyan) visual restraint.
 * ========================================================================= */

import { mountBorderBeam, getActiveBeamCount } from "./leibox/border-beam/BorderBeam.js";

function initBorderBeams() {
    const targets = [
        { selector: ".hero-actions .button-primary", variant: "kunwu", size: "sm", duration: 5.0, strength: 0.78 },
        { selector: ".service-strip", variant: "kunwu", size: "md", duration: 7.4, strength: 0.66 },
        { selector: ".contact-panel", variant: "cyan", size: "md", duration: 7.8, strength: 0.62 }
    ];

    for (const cfg of targets) {
        const el = document.querySelector(cfg.selector);
        if (!el) continue;
        mountBorderBeam(el, {
            variant: cfg.variant,
            size: cfg.size,
            duration: cfg.duration,
            strength: cfg.strength
        });
    }

    document.documentElement.dataset.activeBorderBeams = String(getActiveBeamCount());
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBorderBeams);
} else {
    initBorderBeams();
}
