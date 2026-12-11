/* =========================================================================
 * Module C: LeiBox AI Native Components Integration
 * 1. border-beam (strictly <= 4 active beams, gold/cyan Kunwu palette, IO pause)
 * 2. thinking-orb (180-dot dissolve particle orb, sword-qi pointer scatter, IO pause)
 * ========================================================================= */

import { mountBorderBeam, getActiveBeamCount } from "./leibox/border-beam/BorderBeam.js";
import { createThinkingOrb } from "./leibox/thinking-orb/ThinkingOrbEngine.js";

const ORB_MODES = {
    idle: { label: "IDLE", caption: "AI Native 内核待命 · 划过剑气拨开 180 粒子" },
    thinking: { label: "THINKING", caption: "A01 · 需求拆解、PRD 与产品架构推演中" },
    searching: { label: "SEARCHING", caption: "A02 · 全栈原型、SwiftUI 与 Agent 工程检索" },
    listening: { label: "LISTENING", caption: "A03 · 用户反馈、社区信号与内容增长感知" },
    done: { label: "SHIPPED", caption: "A04 · 复盘沉淀为可复用知识资产与上线交付" }
};

function initBorderBeams() {
    // Strictly <= 4 simultaneous border beams across the entire site
    const targets = [
        { selector: ".hero-actions .button-primary", variant: "kunwu", size: "sm", duration: 4.4, strength: 0.92 },
        { selector: ".ai-native-banner", variant: "kunwu", size: "md", duration: 6.2, strength: 0.88 },
        { selector: ".capability-grid .capability-card:first-child", variant: "gold", size: "md", duration: 5.8, strength: 0.84 },
        { selector: ".contact-panel", variant: "cyan", size: "md", duration: 6.6, strength: 0.82 }
    ];

    const controllers = [];
    for (const cfg of targets) {
        const el = document.querySelector(cfg.selector);
        if (!el) continue;
        controllers.push(
            mountBorderBeam(el, {
                variant: cfg.variant,
                size: cfg.size,
                duration: cfg.duration,
                strength: cfg.strength
            })
        );
    }

    document.documentElement.dataset.activeBorderBeams = String(getActiveBeamCount());
    return controllers;
}

function initThinkingOrb() {
    const host = document.getElementById("aiThinkingOrb");
    const stage = document.querySelector("[data-thinking-orb-stage]");
    if (!host || !stage) return null;

    const statusBadge = document.getElementById("orbStateBadge");
    const statusCaption = document.getElementById("orbStateCaption");
    const modeButtons = [...stage.querySelectorAll(".orb-mode-btn")];

    const isCompact = window.matchMedia("(max-width: 760px)").matches;
    let currentState = "thinking";
    let lockedByClick = false;

    // Color tuned to cold-cyan (#8fd2e3) with gilded success token (#c7a56d)
    host.style.setProperty("--dissolve-foreground", "#8fd2e3");
    host.style.setProperty("--dissolve-success", "#d8bb8d");
    host.style.setProperty("--dissolve-danger", "#ff668a");

    const orb = createThinkingOrb(host, {
        state: currentState,
        size: isCompact ? 116 : 136,
        dots: 180,
        dotSize: isCompact ? 2.4 : 2.6,
        interactive: true,
        color: "#8fd2e3",
        haptics: false
    });

    // Track offscreen visibility on container for diagnostics (engine itself also uses IO to pause rAF)
    if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(
            ([entry]) => {
                stage.dataset.orbVisible = String(entry.isIntersecting);
            },
            { threshold: 0.02 }
        );
        io.observe(host);
    }

    function setOrbState(nextState, { announceSound = false, step = 0 } = {}) {
        if (!ORB_MODES[nextState]) return;
        currentState = nextState;
        orb.update({ state: nextState });
        stage.dataset.orbState = nextState;

        if (statusBadge) statusBadge.textContent = ORB_MODES[nextState].label;
        if (statusCaption) statusCaption.textContent = ORB_MODES[nextState].caption;

        modeButtons.forEach((btn) => {
            const active = btn.dataset.orbMode === nextState;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
        });

        if (announceSound) {
            window.__swordAudio?.playOrbMorph?.(step);
        }
    }

    modeButtons.forEach((btn, idx) => {
        btn.addEventListener("click", () => {
            lockedByClick = true;
            setOrbState(btn.dataset.orbMode, { announceSound: true, step: idx });
        });
    });

    // Clicking directly on the orb cycles through AI agent states
    const cycleOrder = ["idle", "thinking", "searching", "listening", "done"];
    host.addEventListener("click", () => {
        const nextIdx = (cycleOrder.indexOf(currentState) + 1) % cycleOrder.length;
        lockedByClick = true;
        setOrbState(cycleOrder[nextIdx], { announceSound: true, step: nextIdx });
    });

    // Hovering the 4 capability cards morphs the orb into matching AI states
    const cardModes = ["thinking", "searching", "listening", "done"];
    const capCards = [...document.querySelectorAll(".capability-grid .capability-card")];
    capCards.forEach((card, idx) => {
        card.addEventListener("pointerenter", (event) => {
            if (event.pointerType === "touch") return;
            lockedByClick = false;
            setOrbState(cardModes[idx] || "thinking", { announceSound: false });
        });
    });

    const capGrid = document.querySelector(".capability-grid");
    capGrid?.addEventListener("pointerleave", () => {
        if (!lockedByClick) {
            setOrbState("idle", { announceSound: false });
        }
    });

    // Keep size responsive across viewport changes
    const mq = window.matchMedia("(max-width: 760px)");
    mq.addEventListener("change", () => {
        orb.update({
            size: mq.matches ? 116 : 136,
            dotSize: mq.matches ? 2.4 : 2.6
        });
    });

    setOrbState("thinking", { announceSound: false });
    return orb;
}

function bootAiNative() {
    initBorderBeams();
    initThinkingOrb();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAiNative);
} else {
    bootAiNative();
}
