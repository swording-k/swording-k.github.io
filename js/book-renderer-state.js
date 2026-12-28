// Single Active Renderer state machine and unified full-book navigation helpers.
// Guarantees HTML (.epic-book), WebGL 3D (<canvas.epic-webgl>), and Mobile (.mobile-readable)
// are strictly mutually exclusive, and all page/chapter controls drive one consistent state.

import { chapterPage, pageChapter } from './portfolio-book-state.mjs?v=2';

export const RENDERER_MODES = Object.freeze({
  HTML: 'html',
  WEBGL: 'webgl',
  MOBILE: 'mobile'
});

/**
 * Pure state machine enforcing the Single Active Renderer Invariant.
 * Any transition away from an active disposable renderer deterministically disposes it;
 * any late async mount resolving after disposal or fallback is immediately disposed.
 */
export function createRendererStateMachine(initialMode = RENDERER_MODES.HTML) {
  let mode = initialMode;
  let activeInstance = null;
  let generation = 0;

  function disposeCurrent() {
    if (!activeInstance) return;
    const prev = activeInstance;
    activeInstance = null;
    try {
      prev.dispose?.();
    } catch {
      // Never allow cleanup errors to block fallback recovery.
    }
  }

  return {
    getMode: () => mode,
    getGeneration: () => generation,
    getActiveInstance: () => activeInstance,
    beginAsyncUpgrade() {
      return ++generation;
    },
    activate(nextMode, instance, token = generation) {
      if (nextMode !== RENDERER_MODES.WEBGL && nextMode !== RENDERER_MODES.MOBILE) {
        throw new Error(`Invalid upgraded renderer mode: ${nextMode}`);
      }
      if (token !== generation) {
        // Stale async upgrade finished after another transition; dispose immediately!
        try {
          instance?.dispose?.();
        } catch {
          // Ignore stale cleanup failure.
        }
        return false;
      }
      if (activeInstance && activeInstance !== instance) {
        disposeCurrent();
      }
      activeInstance = instance || null;
      mode = nextMode;
      return true;
    },
    fallbackToHtml() {
      generation++;
      disposeCurrent();
      mode = RENDERER_MODES.HTML;
      return mode;
    },
    snapshot() {
      return {
        mode,
        htmlVisible: mode === RENDERER_MODES.HTML,
        webglActive: mode === RENDERER_MODES.WEBGL,
        mobileActive: mode === RENDERER_MODES.MOBILE
      };
    }
  };
}

/**
 * Apply DOM, ARIA, and CSS class invariants so `.epic-book` and `<canvas.epic-webgl>`
 * can NEVER coexist visually or interactively under `.epic-book-wrap`.
 */
export function applySingleRendererInvariant({ wrap, shell, bookEl, mode }) {
  const isWebGL = mode === RENDERER_MODES.WEBGL;
  const isMobile = mode === RENDERER_MODES.MOBILE;
  const isHtml = mode === RENDERER_MODES.HTML;

  wrap?.classList.toggle('epic-3d-active', isWebGL);
  wrap?.classList.toggle('mobile-bound', isMobile);
  shell?.classList.toggle('epic-spatial', isWebGL);

  if (bookEl) {
    bookEl.hidden = !isHtml;
    bookEl.inert = !isHtml;
    if (isHtml) {
      bookEl.removeAttribute('aria-hidden');
      bookEl.style.removeProperty('display');
    } else {
      bookEl.setAttribute('aria-hidden', 'true');
      bookEl.style.setProperty('display', 'none', 'important');
    }
  }

  if (!isWebGL) {
    wrap?.querySelectorAll('.epic-webgl,.epic-crisp-layer').forEach((node) => node.remove());
    shell?.querySelectorAll('.epic-model-tools').forEach((node) => node.remove());
  }
  if (!isMobile) {
    wrap?.querySelectorAll('.mobile-readable').forEach((node) => node.remove());
  }
}

/**
 * Compute unified UI & navigation state for any page across Front Cover (0),
 * all chapter spreads (1..2N), and Back Cover (2N+1).
 */
export function computeBookControlState({
  page = 0,
  totalPages = 2,
  chapterCount = 0,
  portrait = false
} = {}) {
  const safeTotal = Math.max(2, totalPages);
  const safePage = Math.max(0, Math.min(safeTotal - 1, Math.trunc(Number(page) || 0)));
  const isFrontCover = safePage === 0;
  const isBackCover = safePage === safeTotal - 1;
  const isCover = isFrontCover || isBackCover;
  const chapterIndex = chapterCount > 0 ? pageChapter(safePage, chapterCount) : 0;

  // Front cover: "next-chapter" opens Chapter 0; "previous-chapter" is disabled.
  // Back cover: "previous-chapter" reopens last Chapter (N-1); "next-chapter" is disabled.
  const prevChapterDisabled = chapterCount <= 0 || isFrontCover || (!isBackCover && chapterIndex <= 0);
  const nextChapterDisabled =
    chapterCount <= 0 || isBackCover || (!isFrontCover && chapterIndex >= chapterCount - 1);

  const prevChapterTargetPage =
    chapterCount <= 0
      ? 0
      : isBackCover
        ? chapterPage(chapterCount - 1, chapterCount)
        : chapterPage(Math.max(0, chapterIndex - 1), chapterCount);

  const nextChapterTargetPage =
    chapterCount <= 0
      ? 0
      : isFrontCover
        ? chapterPage(0, chapterCount)
        : chapterPage(Math.min(chapterCount - 1, chapterIndex + 1), chapterCount);

  const spreadStart = safePage === 0 ? 0 : safePage % 2 === 0 ? safePage - 1 : safePage;

  return {
    page: safePage,
    chapterIndex,
    isFrontCover,
    isBackCover,
    isCover,
    prevDisabled: isFrontCover,
    nextDisabled: isBackCover,
    prevChapterDisabled,
    nextChapterDisabled,
    prevChapterTargetPage,
    nextChapterTargetPage,
    spreadStart,
    portrait: Boolean(portrait)
  };
}

/**
 * Split pointer gestures cleanly into `< 6px` tap vs `>= 6px` drag:
 * - Outer 22% margin/corner tap -> oblique curl turn (`turn-next` / `turn-prev`)
 * - Inner body tap -> open full project details dialog (`read-chapter`)
 * - Cover tap -> open cover (`open-cover` or `turn-prev` on back-cover spine edge)
 */
export function classifyBookPointerTap({
  dx = 0,
  dy = 0,
  bx = 0,
  by = 0,
  width = 2.65,
  height = 3.65,
  page = 0,
  totalPages = 2,
  chapterCount = 0,
  portrait = false
} = {}) {
  if (Math.hypot(dx, dy) >= 6) {
    return { kind: 'drag' };
  }

  const isFrontCover = page === 0;
  const isBackCover = page === totalPages - 1;
  const halfH = height * 0.5;
  const v = Math.max(0, Math.min(1, (by + halfH) / height));
  // Subtle natural oblique hint even if tapped near vertical middle.
  const centeredV = Math.abs(v - 0.5) < 0.08 ? -0.18 : (v - 0.5) * 1.15;
  const theta = Math.max(-0.55, Math.min(0.55, centeredV));

  if (isFrontCover) {
    return { kind: 'open-cover', targetPage: 1, theta };
  }
  if (isBackCover) {
    if (bx < width * 0.22) {
      return { kind: 'turn-prev', theta };
    }
    return { kind: 'open-cover', targetPage: 1, theta };
  }

  const edgeThreshold = width * 0.78;
  if (portrait) {
    if (bx > edgeThreshold && page < totalPages - 1) {
      return { kind: 'turn-next', theta };
    }
    if (bx < width * 0.22 && page > 0) {
      return { kind: 'turn-prev', theta };
    }
  } else {
    if (bx > edgeThreshold && page < totalPages - 1) {
      return { kind: 'turn-next', theta };
    }
    if (bx < -edgeThreshold && page > 0) {
      return { kind: 'turn-prev', theta };
    }
  }

  if (chapterCount > 0) {
    return {
      kind: 'read-chapter',
      chapterIndex: pageChapter(page, chapterCount)
    };
  }
  return { kind: 'none' };
}
