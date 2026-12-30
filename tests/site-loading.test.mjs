import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { watchImages } from '../js/image-loading.js';

const file = path => new URL(path, new URL('../', import.meta.url));
const source = path => readFileSync(file(path), 'utf8');

function imageFrame(...images) {
    let status;
    return {
        dataset: {},
        querySelectorAll: () => images,
        querySelector: () => status,
        append: node => { status = node; },
        ownerDocument: {
            createElement: () => ({
                setAttribute() {},
                remove: () => { status = undefined; }
            })
        }
    };
}
function image(complete, naturalWidth) {
    return Object.assign(new EventTarget(), { complete, naturalWidth, dataset: {} });
}

test('CSS leaves reveal content and the source project list readable before scripts run', () => {
    const rule = source('css/style.css').match(/^\.reveal\s*\{([^}]+)\}/m);
    assert.match(rule?.[1] ?? '', /opacity:\s*1\b/);
    assert.doesNotMatch(rule[1], /visibility:\s*hidden|display:\s*none/);
    assert.doesNotMatch(source('css/portfolio-book.css'), /\.epic-book-pending[^{}]*\.project-ledger/);
    assert.match(source('index.html'), /class="life-stage" data-image-frame><img[^>]+loading="lazy"/);
});

test('image status clears on load and handles already cached and failed images', () => {
    const cached = image(true, 853);
    const pending = image(false, 0);
    const frame = imageFrame(cached, pending);
    watchImages(frame);
    assert.equal(cached.dataset.imageState, 'ready');
    assert.equal(frame.dataset.imageState, 'loading');
    assert.equal(frame.querySelector().textContent, '图片加载中…');

    pending.complete = true;
    pending.naturalWidth = 1024;
    pending.dispatchEvent(new Event('load'));
    assert.equal(frame.dataset.imageState, 'ready');
    assert.equal(frame.querySelector(), undefined);

    const broken = image(false, 0);
    watchImages(frame, [broken]);
    broken.complete = true;
    broken.dispatchEvent(new Event('error'));
    assert.equal(frame.dataset.imageState, 'error');
    assert.equal(frame.querySelector().textContent, '图片暂不可用');

    watchImages(frame, [cached]);
    broken.dispatchEvent(new Event('error'));
    assert.equal(frame.dataset.imageState, 'ready', 'an abandoned carousel request cannot restore its fallback');
    assert.equal(frame.querySelector(), undefined);

    const alreadyBroken = imageFrame(broken);
    watchImages(alreadyBroken);
    assert.equal(alreadyBroken.dataset.imageState, 'error');
});

test('homepage and blog use the shared loader with motion-safe styling', () => {
    const home = source('index.html');
    const article = source('blog/article/high-agency-dan-koe/index.html');
    for (const html of [home, article]) {
        assert.match(html, /src="\/js\/image-loading\.js\?v=1"/);
        assert.match(html, /href="\/css\/image-loading\.css\?v=1"/);
        assert.match(html, /class="plate" data-image-frame/);
    }
    assert.match(home, /data-sword-role="showcase"[^>]*fetchpriority="high"/);
    assert.match(article, /class="article-image-frame" data-image-frame><img[^>]*loading="lazy"/);
    assert.match(source('css/image-loading.css'), /@media \(prefers-reduced-motion: reduce\)[\s\S]+animation: none/);
});

test('compressed assets meet homepage and blog image budgets', () => {
    const size = path => statSync(file(path)).size;
    const life = readdirSync(file('images/life'));
    assert.equal(life.length, 8);
    for (const photo of life) {
        assert.match(photo, /^life-\d{8}\.webp$/);
        assert.ok(size('images/life/' + photo) <= 260 * 1024, photo);
        assert.ok(source('js/life-carousel.js').includes(`images/life/${photo}`), photo);
    }
    for (const icon of ['atoll', 'workisland', 'codex-theme-creator', 'last-bookstore']) {
        assert.ok(size(`images/${icon}-icon.webp`) < 60_000, icon);
    }
    assert.ok(size('images/affiliation-csu.webp') < 60_000);
    assert.ok(size('images/last-bookstore-poster.webp') < 180_000);
    assert.ok(size('images/longclaw-screen-used-weathered-v2-transparent.webp') < 200_000);
    const total = directory => readdirSync(file(directory), { recursive:true, withFileTypes:true })
        .filter(entry => entry.isFile())
        .reduce((bytes, entry) => bytes + statSync(`${entry.parentPath}/${entry.name}`).size, 0);
    assert.ok(total('images') + total('blog/assets') <= 9_900_000, 'retain at least 83% savings from the 60,923,194 byte baseline (budget raised 2026-12-30 for the 13-image Personal Agent article, compressed to WebP)');
});

test('Three.js is only reached through the desktop book activation gate', () => {
    const html = source('index.html');
    const book = source('js/portfolio-book.js');
    assert.doesNotMatch(html, /three\.module|portfolio-book-3d/);
    const scripts = readdirSync(file('js')).filter(name => /\.(?:m?js)$/.test(name));
    for (const script of scripts) {
        const imports = [...source(`js/${script}`).matchAll(/^import\b[^\n]*/gm)].map(match => match[0]);
        if (script === 'portfolio-book-3d.js') {
            assert.ok(imports.some(line => line.includes('three.module.min.js')));
        } else {
            assert.ok(imports.every(line => !/three\.module|portfolio-book-3d/.test(line)), script);
        }
    }
    assert.match(book, /if\(mobileReading\)\{\s+startLoadingGuard\(\);\s+import\('\.\/mobile-book\.js/);
    assert.match(book, /function startDesktopBook\(\)[\s\S]*?if\(started\)return;\s+if\(!desktop\.matches\)\{\s+finishLoading\(\);\s+return;\s+\}[\s\S]*?loadFullBook\(\);/);
    assert.match(book, /closest\?\.\('a\[href="#projects"\]'\)\)startDesktopBook\(\)/);
    assert.match(book, /entry\.isIntersecting\)\)startDesktopBook\(\);\s+\},\{rootMargin:'700px'\}\);/);
    assert.match(book, /await import\('\.\/portfolio-book-3d\.js/);
});
