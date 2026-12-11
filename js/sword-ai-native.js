/* =========================================================================
 * Restrained LeiBox BorderBeam Accents (<= 2 active, offscreen IO paused)
 * Preserves dark-gold (--gold) & cold-cyan (--cyan) editorial restraint.
 * ========================================================================= */

import { mountBorderBeam, getActiveBeamCount } from "./leibox/border-beam/BorderBeam.js";

function initBorderBeams() {
    const targets = [
        { selector: ".hero-actions .button-primary", variant: "kunwu", size: "sm", duration: 5.2, strength: 0.72 },
        { selector: ".engagement-cta", variant: "kunwu", size: "sm", duration: 6.4, strength: 0.62 }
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
