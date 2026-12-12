import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const load = name => readFileSync(new URL(name, root), 'utf8');
const index = load('blog/index.html');
const home = load('index.html');
const rss = load('blog/rss.xml');
const slugs = [...rss.matchAll(/<link>https:\/\/killian\.com\.cn\/blog\/article\/([\w-]+)\/<\/link>/g)].map(match => match[1]);

test('home selection, journal shelf and feed agree with the published sources', () => {
  const sources = readdirSync(new URL('blog/content/',root)).filter(f => /\.(md|json)$/.test(f));
  assert.equal(slugs.length, sources.length);
  assert.equal(new Set(slugs).size, sources.length);
  const strip = home.match(/<!-- latest-essays:start -->([\s\S]+?)<!-- latest-essays:end -->/)[1];
  const links = html => [...html.matchAll(/href="\/blog\/article\/([\w-]+)\/"/g)].map(match => match[1]);
  assert.deepEqual(links(strip),slugs.slice(0,3));
  assert.deepEqual(links(index.slice(index.indexOf('class="entries"'))),slugs);
  assert.ok(home.indexOf('id="projects"') < home.indexOf('id="essays"'));
  assert.match(index,/data-view="shelf"/);
  assert.match(index,/data-view="list"/);
});

test('every article heading has a reachable entry and every cover exists locally', () => {
  for (const slug of slugs) {
    const page = load('blog/article/' + slug + '/index.html');
    const headings = [...page.matchAll(/<h[23]\s+[^>]*?\bid="([^"]+)"/g)].map(match => match[1]);
    const links = [...page.matchAll(/<a href="#([^"]+)" class="depth-[23]"/g)].map(match => match[1]);
    assert.deepEqual(links, headings, slug);
    assert.equal(new Set(links).size, links.length, slug);
    assert.match(page, /class="theme"/);
    const cover = page.match(/class="plate"[^>]*><img src="\/([^"]+)"/)?.[1];
    assert.ok(cover && existsSync(new URL(cover, root)), slug);
    assert.ok(index.includes('src="/' + cover + '"'));
    assert.ok(page.includes('view-transition-name:cover-' + slug));
  }
});

test('published pages keep local motion assets, reduced motion and first-party endpoints', () => {
  const motion = load('js/journal-motion.js');
  assert.match(motion, /pointer:fine.*prefers-reduced-motion:no-preference/);
  assert.match(motion, /gsap\.ticker\.remove/);
  assert.match(load('css/journal.css'), /@view-transition\s*\{\s*navigation:\s*auto/);
  for (const page of [home,index,...slugs.map(slug=>load('blog/article/'+slug+'/index.html'))]) {
    assert.doesNotMatch(page, /\.vercel\.app|<(?:script|link)\b[^>]+(?:src|href)="https?:/i);
    assert.match(page,/journal-motion\.js/);
  }
  for (const file of ['js/main.js','blog/assets/blog-engage.js']) {
    const source = load(file);
    assert.doesNotMatch(source,/\.vercel\.app/);
    assert.match(source,/https:\/\/api\.killian\.com\.cn\/api\//);
  }
});
