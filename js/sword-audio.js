/* =========================================================================
 * Module D: Optional Pentatonic Web Audio Synth (Zero external audio files)
 * Default muted; remembers state in localStorage; silent under reduced-motion.
 * ========================================================================= */

const STORAGE_KEY = "baojian:sound-enabled";
const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

// D Major Pentatonic scale (Hz): D5, E5, F#5, A5, B5, D6, E6, F#6
const PENTATONIC = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

let audioCtx = null;
let enabled = false;
let hoverStep = 0;
let lastHoverAt = 0;

function readPreference() {
    try {
        return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch (_) {
        return false;
    }
}

function writePreference(val) {
    try {
        window.localStorage.setItem(STORAGE_KEY, val ? "1" : "0");
    } catch (_) {
        // Ignore storage restriction
    }
}

function ensureContext() {
    if (reducedMedia.matches) return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtx) {
        audioCtx = new AudioCtor();
    }
    if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

/**
 * Play a restrained metallic-pentatonic harmonic note.
 */
function playMetallicTone(freq, { gain = 0.036, duration = 0.24, overtoneRatio = 2.756, overtoneMix = 0.14 } = {}) {
    if (!enabled || reducedMedia.matches) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(gain, now + 0.008);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    master.connect(ctx.destination);

    // Warm fundamental sine
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(master);

    // Subtle crisp metallic blade harmonic
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * overtoneRatio, now);
    g2.gain.setValueAtTime(overtoneMix, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.65);
    osc2.connect(g2);
    g2.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
}

function playHover(indexHint) {
    if (!enabled || reducedMedia.matches) return;
    const now = performance.now();
    if (now - lastHoverAt < 65) return;
    lastHoverAt = now;

    const idx =
        typeof indexHint === "number"
            ? Math.abs(indexHint) % PENTATONIC.length
            : hoverStep++ % PENTATONIC.length;

    playMetallicTone(PENTATONIC[idx], { gain: 0.026, duration: 0.19, overtoneMix: 0.12 });
}

function playClick(indexHint) {
    if (!enabled || reducedMedia.matches) return;
    const idx =
        typeof indexHint === "number"
            ? Math.abs(indexHint) % PENTATONIC.length
            : 3;
    const base = PENTATONIC[idx];
    playMetallicTone(base, { gain: 0.04, duration: 0.24, overtoneMix: 0.18 });
    // Soft octave sparkle 18ms later
    window.setTimeout(() => {
        if (enabled && !reducedMedia.matches) {
            playMetallicTone(base * 1.5, { gain: 0.018, duration: 0.16, overtoneMix: 0.1 });
        }
    }, 18);
}

function playWeaponSwitch() {
    if (!enabled || reducedMedia.matches) return;
    // Resonant unsheathe fifth chord: D5 -> A5 -> F#6
    playMetallicTone(587.33, { gain: 0.038, duration: 0.38, overtoneRatio: 2.91, overtoneMix: 0.22 });
    window.setTimeout(() => {
        playMetallicTone(880.0, { gain: 0.03, duration: 0.34, overtoneRatio: 2.756, overtoneMix: 0.2 });
    }, 45);
    window.setTimeout(() => {
        playMetallicTone(1479.98, { gain: 0.016, duration: 0.28, overtoneRatio: 2.5, overtoneMix: 0.15 });
    }, 95);
}

function playOrbMorph(step = 0) {
    if (!enabled || reducedMedia.matches) return;
    const freq = PENTATONIC[(step + 2) % PENTATONIC.length];
    playMetallicTone(freq, { gain: 0.03, duration: 0.28, overtoneRatio: 2.0, overtoneMix: 0.14 });
}

function initSwordAudio() {
    const toggleBtn = document.getElementById("soundToggle");
    // Respect default muted: only auto-enable if user explicitly persisted ON before and not reduced-motion
    enabled = !reducedMedia.matches && readPreference();

    function syncButton() {
        if (!toggleBtn) return;
        const active = enabled && !reducedMedia.matches;
        toggleBtn.setAttribute("aria-pressed", String(active));
        toggleBtn.classList.toggle("is-active", active);
        toggleBtn.dataset.soundState = active ? "on" : "off";
        toggleBtn.setAttribute("aria-label", active ? "关闭界面轻音效" : "开启界面轻音效");
        const label = toggleBtn.querySelector(".sound-toggle-label");
        if (label) label.textContent = active ? "Sound On" : "Sound";
    }

    function setEnabled(next) {
        enabled = Boolean(next) && !reducedMedia.matches;
        writePreference(enabled);
        syncButton();
        if (enabled) {
            ensureContext();
            // Gentle confirmation two-note chime (D5 -> A5)
            playMetallicTone(587.33, { gain: 0.034, duration: 0.22 });
            window.setTimeout(() => playMetallicTone(880.0, { gain: 0.028, duration: 0.28 }), 70);
        }
    }

    toggleBtn?.addEventListener("click", () => {
        setEnabled(!enabled);
    });

    reducedMedia.addEventListener("change", () => {
        if (reducedMedia.matches) {
            enabled = false;
        }
        syncButton();
    });

    // Wire up delegated melodic hover & click across interactive surfaces
    const hoverSelectors = [
        ".nav-link",
        ".capability-card",
        ".service-card",
        ".service-cta",
        ".hero-actions .button",
        ".contact-link",
        ".social-link-card",
        ".credential-item",
        ".epic-chapter"
    ].join(", ");

    let lastHoveredEl = null;
    document.addEventListener(
        "pointerover",
        (event) => {
            if (!enabled || event.pointerType === "touch") return;
            const match = event.target instanceof Element ? event.target.closest(hoverSelectors) : null;
            if (!match || match === lastHoveredEl) return;
            lastHoveredEl = match;

            const siblings = match.parentElement ? [...match.parentElement.children] : [];
            const idx = siblings.indexOf(match);
            playHover(idx >= 0 ? idx : undefined);
        },
        { passive: true }
    );

    document.addEventListener(
        "click",
        (event) => {
            if (!enabled) return;
            const target = event.target instanceof Element ? event.target : null;
            if (!target || target.closest("#soundToggle")) return;
            if (
                target.closest(
                    ".button, [data-book-action], .epic-chapter, [data-read], .life-carousel, .social-link-card, .contact-link"
                )
            ) {
                playClick();
            }
        },
        { passive: true }
    );

    // Weapon armory switch cue
    let armoryReady = false;
    window.setTimeout(() => {
        armoryReady = true;
    }, 600);
    window.addEventListener("weaponchange", () => {
        if (armoryReady) playWeaponSwitch();
    });

    syncButton();

    window.__swordAudio = {
        isEnabled: () => enabled && !reducedMedia.matches,
        setEnabled,
        toggle: () => setEnabled(!enabled),
        playHover,
        playClick,
        playWeaponSwitch,
        playOrbMorph
    };
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSwordAudio);
} else {
    initSwordAudio();
}
