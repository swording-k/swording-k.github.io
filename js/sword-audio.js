/* =========================================================================
 * Module D (v3): Pentatonic Harmonic Web Audio Synth (Zero external files)
 * Default muted; remembers state in localStorage; silent before audio unlock
 * and under prefers-reduced-motion. Gliding across sibling elements plays
 * ascending D-major pentatonic intervals; clicks resonate crisply.
 * ========================================================================= */

const STORAGE_KEY = "baojian:sound-enabled";
const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");

// D Major Pentatonic scale (Hz): D5, E5, F#5, A5, B5, D6, E6, F#6
const PENTATONIC = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

let audioCtx = null;
let audioUnlocked = false;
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

function unlockContext() {
    if (reducedMedia.matches) return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
        if (!audioCtx) {
            audioCtx = new AudioCtor();
        }
        if (audioCtx.state === "suspended") {
            audioCtx.resume().then(() => {
                audioUnlocked = audioCtx?.state === "running";
            }).catch(() => {});
        } else if (audioCtx.state === "running") {
            audioUnlocked = true;
        }
        return audioCtx;
    } catch (_) {
        return null;
    }
}

function getReadyContext() {
    if (!enabled || reducedMedia.matches || !audioCtx) return null;
    if (audioCtx.state !== "running") return null;
    return audioCtx;
}

/**
 * Play a restrained metallic-pentatonic harmonic note.
 */
function playMetallicTone(freq, { gain = 0.032, duration = 0.22, overtoneRatio = 2.756, overtoneMix = 0.13 } = {}) {
    const ctx = getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(gain, now + 0.007);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    master.connect(ctx.destination);

    // Warm fundamental sine
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc1.connect(master);

    // Crisp plucked metallic harmonic
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * overtoneRatio, now);
    g2.gain.setValueAtTime(overtoneMix, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.62);
    osc2.connect(g2);
    g2.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
}

function playHover(indexHint, { warm = false } = {}) {
    if (!enabled || reducedMedia.matches) return;
    const now = performance.now();
    if (now - lastHoverAt < 60) return;
    lastHoverAt = now;

    const idx =
        typeof indexHint === "number"
            ? Math.abs(indexHint) % PENTATONIC.length
            : hoverStep++ % PENTATONIC.length;

    playMetallicTone(PENTATONIC[idx], {
        gain: warm ? 0.028 : 0.022,
        duration: warm ? 0.25 : 0.18,
        overtoneMix: warm ? 0.14 : 0.11
    });
}

function playClick(indexHint) {
    if (!enabled || reducedMedia.matches) return;
    unlockContext();
    const idx =
        typeof indexHint === "number"
            ? Math.abs(indexHint) % PENTATONIC.length
            : 3;
    const base = PENTATONIC[idx];
    playMetallicTone(base, { gain: 0.038, duration: 0.22, overtoneMix: 0.18 });
    window.setTimeout(() => {
        if (enabled && !reducedMedia.matches) {
            playMetallicTone(base * 1.5, { gain: 0.017, duration: 0.15, overtoneMix: 0.1 });
        }
    }, 18);
}

function playWeaponSwitch() {
    if (!enabled || reducedMedia.matches) return;
    playMetallicTone(587.33, { gain: 0.036, duration: 0.36, overtoneRatio: 2.91, overtoneMix: 0.22 });
    window.setTimeout(() => {
        playMetallicTone(880.0, { gain: 0.028, duration: 0.32, overtoneRatio: 2.756, overtoneMix: 0.18 });
    }, 45);
    window.setTimeout(() => {
        playMetallicTone(1479.98, { gain: 0.015, duration: 0.26, overtoneRatio: 2.5, overtoneMix: 0.14 });
    }, 95);
}

function resolveSiblingIndex(el) {
    if (!el) return undefined;
    if (el.matches(".nav-link")) {
        const items = [...document.querySelectorAll(".nav-links .nav-link")];
        const idx = items.indexOf(el);
        return idx >= 0 ? idx : undefined;
    }
    if (el.matches(".capability-card")) {
        const items = [...document.querySelectorAll(".capability-card")];
        const idx = items.indexOf(el);
        return idx >= 0 ? idx : undefined;
    }
    if (el.matches(".engagement-column")) {
        const items = [...document.querySelectorAll(".engagement-column")];
        const idx = items.indexOf(el);
        return idx >= 0 ? idx + 2 : undefined; // F#5, A5 warm resonance
    }
    if (el.matches(".epic-chapter")) {
        const items = [...document.querySelectorAll(".epic-chapter")];
        const idx = items.indexOf(el);
        return idx >= 0 ? idx : undefined;
    }
    const siblings = el.parentElement ? [...el.parentElement.children] : [];
    const idx = siblings.indexOf(el);
    return idx >= 0 ? idx : undefined;
}

function initSwordAudio() {
    const toggleBtn = document.getElementById("soundToggle");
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
            const ctx = unlockContext();
            if (ctx) {
                const chime = () => {
                    audioUnlocked = true;
                    playMetallicTone(587.33, { gain: 0.032, duration: 0.22 });
                    window.setTimeout(() => playMetallicTone(880.0, { gain: 0.026, duration: 0.28 }), 68);
                };
                if (ctx.state === "running") {
                    chime();
                } else {
                    ctx.resume().then(chime).catch(() => {});
                }
            }
        }
    }

    toggleBtn?.addEventListener("click", () => {
        setEnabled(!enabled);
    });

    // If user previously enabled sound in localStorage, unlock cleanly on first real gesture
    const unlockOnGesture = () => {
        if (enabled && !audioUnlocked) {
            unlockContext();
        }
    };
    document.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    document.addEventListener("keydown", unlockOnGesture, { passive: true });

    reducedMedia.addEventListener("change", () => {
        if (reducedMedia.matches) {
            enabled = false;
        }
        syncButton();
    });

    const hoverSelectors = [
        ".nav-link",
        ".capability-card",
        ".engagement-column",
        ".engagement-cta",
        ".hero-actions .button",
        ".project-ledger span",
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

            const idx = resolveSiblingIndex(match);
            const warm = match.matches(".engagement-column, .engagement-cta");
            playHover(idx, { warm });
        },
        { passive: true }
    );

    document.addEventListener(
        "click",
        (event) => {
            if (!enabled) return;
            const target = event.target instanceof Element ? event.target : null;
            if (!target || target.closest("#soundToggle")) return;
            const interactive = target.closest(
                ".button, .engagement-cta, .engagement-column, .engagement-col-link, [data-book-action], .epic-chapter, [data-read], .life-carousel, .social-link-card, .contact-link"
            );
            if (interactive) {
                playClick(resolveSiblingIndex(interactive));
            }
        },
        { passive: true }
    );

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
        playWeaponSwitch
    };
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSwordAudio);
} else {
    initSwordAudio();
}
