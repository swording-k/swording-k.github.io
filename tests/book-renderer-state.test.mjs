import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  RENDERER_MODES,
  createRendererStateMachine,
  applySingleRendererInvariant,
  computeBookControlState,
  classifyBookPointerTap
} from '../js/book-renderer-state.js';
import { orderChapters } from '../js/portfolio-catalog.mjs';
import { adjacentPage, chapterPage } from '../js/portfolio-book-state.mjs';
import { preloadBookImages, paintBookPage } from '../js/book-page-art.js';

test('Single Active Renderer state machine prevents dual layers and disposes stale or failed WebGL mounts', () => {
  const sm = createRendererStateMachine();
  assert.deepEqual(sm.snapshot(), {
    mode: 'html',
    htmlVisible: true,
    webglActive: false,
    mobileActive: false
  });

  let disposedFirst = 0;
  const token1 = sm.beginAsyncUpgrade();
  // Simulate fallback / context loss before token1 resolves (e.g. startup error or guard reset)
  sm.fallbackToHtml();

  let disposedStale = 0;
  const acceptedStale = sm.activate(
    RENDERER_MODES.WEBGL,
    { dispose: () => { disposedStale++; } },
    token1
  );
  assert.equal(acceptedStale, false, 'stale async WebGL completion must be rejected');
  assert.equal(disposedStale, 1, 'rejected stale WebGL scene must be immediately disposed');
  assert.equal(sm.getMode(), RENDERER_MODES.HTML);

  const token2 = sm.beginAsyncUpgrade();
  const accepted = sm.activate(
    RENDERER_MODES.WEBGL,
    { dispose: () => { disposedFirst++; } },
    token2
  );
  assert.equal(accepted, true);
  assert.deepEqual(sm.snapshot(), {
    mode: 'webgl',
    htmlVisible: false,
    webglActive: true,
    mobileActive: false
  });

  // Simulate unrecoverable WebGL context loss -> returns cleanly to single HTML layer
  sm.fallbackToHtml();
  assert.equal(disposedFirst, 1);
  assert.equal(sm.getMode(), RENDERER_MODES.HTML);
});

test('applySingleRendererInvariant enforces display:none + hidden + inert on .epic-book and purges orphaned 3D nodes', () => {
  const removed = [];
  const makeClassList = () => {
    const set = new Set();
    return {
      set,
      toggle(cls, force) {
        if (force) set.add(cls);
        else set.delete(cls);
      },
      has: (cls) => set.has(cls)
    };
  };
  const attrs = new Map();
  const styles = new Map();
  const bookEl = {
    hidden: false,
    inert: false,
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
    style: {
      setProperty: (k, v, p) => styles.set(k, `${v}${p ? '!' + p : ''}`),
      removeProperty: (k) => styles.delete(k)
    }
  };
  const orphanCanvas = { remove: () => removed.push('canvas') };
  const orphanTools = { remove: () => removed.push('tools') };
  const wrap = {
    classList: makeClassList(),
    querySelectorAll: (sel) => (sel.includes('epic-webgl') ? [orphanCanvas] : [])
  };
  const shell = {
    classList: makeClassList(),
    querySelectorAll: (sel) => (sel.includes('epic-model-tools') ? [orphanTools] : [])
  };

  applySingleRendererInvariant({ wrap, shell, bookEl, mode: RENDERER_MODES.WEBGL });
  assert.equal(wrap.classList.has('epic-3d-active'), true);
  assert.equal(shell.classList.has('epic-spatial'), true);
  assert.equal(bookEl.hidden, true);
  assert.equal(bookEl.inert, true);
  assert.equal(attrs.get('aria-hidden'), 'true');
  assert.equal(styles.get('display'), 'none!important');

  applySingleRendererInvariant({ wrap, shell, bookEl, mode: RENDERER_MODES.HTML });
  assert.equal(wrap.classList.has('epic-3d-active'), false);
  assert.equal(shell.classList.has('epic-spatial'), false);
  assert.equal(bookEl.hidden, false);
  assert.equal(bookEl.inert, false);
  assert.equal(attrs.has('aria-hidden'), false);
  assert.equal(styles.has('display'), false);
  assert.deepEqual(removed, ['canvas', 'tools']);
});

test('real index.html catalog wires official Gaze icon, eliminates fake AI icons, and flips Cover -> Back Cover -> Cover with zero errors', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const projectsSection = html.slice(html.indexOf('id="projects"'), html.indexOf('<!-- latest-essays:start -->'));
  const featuredChunk = projectsSection.slice(
    projectsSection.indexOf('<div class="featured-project'),
    projectsSection.indexOf('<div class="showcase-rail">')
  );
  const articleChunks = [...projectsSection.matchAll(/<article\s+class="[^"]*project-card[^"]*"[\s\S]*?<\/article>/g)].map((m) => m[0]);
  const parsed = [featuredChunk, ...articleChunks].map((chunk) => {
    const category = chunk.match(/data-book-category="([^"]+)"/)?.[1] || '';
    const title = chunk.match(/<h3>([^<]+)<\/h3>/)?.[1]?.trim() || '';
    const headMatch = chunk.match(/class="(?:featured-visual|project-card-head)"[^>]*>([\s\S]*?)<\/div>/);
    const iconSrc = headMatch?.[1]?.match(/<img[^>]+src="([^"]+)"/)?.[1] || null;
    return {
      title,
      category,
      label: '项目标签',
      intro: '项目简介内容',
      notes: '项目备注',
      links: [],
      icon: iconSrc ? { getAttribute: (attr) => (attr === 'src' ? iconSrc : null) } : null
    };
  });

  assert.ok(parsed.length >= 15, `expected >= 15 projects in index.html, found ${parsed.length}`);
  const chapters = orderChapters(parsed);
  const mineRadio = chapters.find((ch) => ch.title === 'MineRadio');
  const gaze = chapters.find((ch) => ch.title === 'Gaze');
  const notes = chapters.find((ch) => ch.title === 'AI Job Notes');
  assert.ok(mineRadio, 'MineRadio must exist in ordered chapters');
  assert.ok(gaze, 'Gaze must exist in ordered chapters');
  assert.equal(
    gaze.icon?.getAttribute('src'),
    'images/gaze-icon.webp',
    'Gaze must wire its authentic official App Icon instead of a placeholder'
  );
  assert.equal(notes?.icon, null, 'Pure knowledge-base / blog / web-only entries use Swiss chapter numbering without fake icons');
  assert.doesNotMatch(
    html,
    /esports-talent-icon\.webp|ai-job-notes-icon\.svg|blog-project-icon\.svg|desktop-portfolio-icon\.svg/
  );
  assert.equal(gaze.index, mineRadio.index + 1, 'Gaze sits immediately after MineRadio');

  const totalPages = chapters.length * 2 + 2;

  // 1. Preload & paint EVERY page (0 .. totalPages-1), including MineRadio (15/16) and Gaze (17/18), must never throw!
  assert.doesNotThrow(() => {
    preloadBookImages(chapters, () => null);
  });

  const mockCtx = {
    canvas: { width: 1024, height: 1408 },
    save() {},
    restore() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (v) => ({ width: v.length * 20 }),
    fillText() {},
    drawImage() {}
  };
  for (let p = 0; p < totalPages; p++) {
    assert.doesNotThrow(() => {
      paintBookPage(mockCtx, p, totalPages, chapters, () => null);
    }, `paintBookPage threw on page ${p}`);
  }

  // 2. Full forward traversal Cover (0) -> every spread -> Back Cover (totalPages - 1) and full reverse traversal -> Cover (0)
  const visitedForward = [0];
  let curr = 0;
  while (curr < totalPages - 1) {
    const next = adjacentPage(curr, totalPages, false, 1);
    assert.ok(next > curr, `forward turn stuck at page ${curr}`);
    curr = next;
    visitedForward.push(curr);
  }
  assert.equal(curr, totalPages - 1, 'must reach Back Cover');
  assert.ok(visitedForward.includes(chapterPage(mineRadio.index, chapters.length)));
  assert.ok(visitedForward.includes(chapterPage(gaze.index, chapters.length)));

  while (curr > 0) {
    const prev = adjacentPage(curr, totalPages, false, -1);
    assert.ok(prev < curr, `reverse turn stuck at page ${curr}`);
    curr = prev;
  }
  assert.equal(curr, 0, 'must return cleanly to Front Cover');

  // 3. Verify unified control state on Front Cover, MineRadio, and Back Cover
  const coverState = computeBookControlState({ page: 0, totalPages, chapterCount: chapters.length });
  assert.equal(coverState.prevDisabled, true);
  assert.equal(coverState.prevChapterDisabled, true);
  assert.equal(coverState.nextChapterDisabled, false);
  assert.equal(coverState.nextChapterTargetPage, 1);

  const backState = computeBookControlState({ page: totalPages - 1, totalPages, chapterCount: chapters.length });
  assert.equal(backState.nextDisabled, true);
  assert.equal(backState.nextChapterDisabled, true);
  assert.equal(backState.prevChapterDisabled, false);
  assert.equal(backState.prevChapterTargetPage, chapterPage(chapters.length - 1, chapters.length));
});

test('pointer tap vs drag classifier cleanly splits <6px taps and >=6px drags', () => {
  assert.equal(classifyBookPointerTap({ dx: 8, dy: 2, page: 15, totalPages: 32, chapterCount: 15 }).kind, 'drag');
  assert.equal(classifyBookPointerTap({ dx: 2, dy: 1, bx: 1.0, by: 0, page: 0, totalPages: 32, chapterCount: 15 }).kind, 'open-cover');
  assert.equal(classifyBookPointerTap({ dx: 1, dy: 1, bx: 2.4, by: 1.5, page: 15, totalPages: 32, chapterCount: 15 }).kind, 'turn-next');
  assert.equal(classifyBookPointerTap({ dx: 1, dy: 1, bx: -2.4, by: -1.5, page: 15, totalPages: 32, chapterCount: 15 }).kind, 'turn-prev');
  const bodyTap = classifyBookPointerTap({ dx: 2, dy: 2, bx: 0.8, by: 0.1, page: 15, totalPages: 32, chapterCount: 15 });
  assert.equal(bodyTap.kind, 'read-chapter');
  assert.equal(bodyTap.chapterIndex, 7);
});
