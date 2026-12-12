import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'

// Exercise the production build against a separate site. Never substitute real homepage content.
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'journal-'))
  t.after(() => rmSync(dir, { recursive:true, force:true }))
  for (const folder of ['content', 'scripts', 'assets/plates']) mkdirSync(join(dir, 'blog', folder), { recursive:true })
  const write = (name, text) => writeFileSync(join(dir, name), text)
  const read = name => readFileSync(join(dir, name), 'utf8')
  const blog = fileURLToPath(new URL('../blog/', import.meta.url))
  symlinkSync(join(blog, 'node_modules'), join(dir, 'blog/node_modules'), 'dir')
  copyFileSync(join(blog, 'scripts/build.mjs'), join(dir, 'blog/scripts/build.mjs'))
  write('index.html', 'before<!-- latest-essays:start -->old<!-- latest-essays:end -->after')
  write('blog/assets/plates/site-cover.webp', 'default')
  write('blog/assets/custom.webp', 'cover')
  const run = () => execFileSync(process.execPath, ['blog/scripts/build.mjs'], { cwd:dir, stdio:'pipe' })
  const add = (slug, date, fields = '', body = '## 章节\n\n正文') =>
    write('blog/content/' + slug + '.md', (`---\ntitle: "${slug}: $& <标题>"\nsummary: 摘要\ndate: ${date}\n${fields}---\n\n${body}`).replaceAll('\n', '\r\n'))
  return { dir, run, write, read, add }
}

test('one Markdown build updates the feed, shelf, article and exactly three homepage cards, idempotently', t => {
  const { add, read, run } = fixture(t)
  add('first', '2026-12-02')
  add('second', '2026-12-03', 'cover: /blog/assets/missing.png\n')
  add('third', '2026-12-04', 'category: 项目复盘\ntags: AI 产品, 开发，开发\ncover: /blog/assets/custom.webp\n')
  add('earliest', '2026-12-01', 'cover: https://example.org/cover.png\n')
  run()
  const home = read('index.html')
  assert.match(home, /^before<!-- latest-essays:start -->[\s\S]+<!-- latest-essays:end -->after$/)
  assert.deepEqual([...home.matchAll(/href="\/blog\/article\/([^/]+)\//g)].map(m => m[1]), ['third', 'second', 'first'])
  assert.ok(home.includes('third: $&amp; &lt;标题&gt;'))
  assert.match(home, /全部 4 篇/)
  assert.match(home, /src="\/blog\/assets\/custom.webp"/)
  assert.equal(home.match(/plates\/site-cover.webp/g).length, 2)
  const index = read('blog/index.html')
  assert.match(index, /data-category="Project Review" data-tags="AI 产品,开发"/)
  assert.match(index, /<option>AI 产品<\/option>/)
  const article = slug => read('blog/article/' + slug + '/index.html')
  assert.match(article('third'), /<span>项目复盘<\/span>/)
  assert.match(article('third'), /src="\/blog\/assets\/custom.webp"/)
  assert.match(article('third'), /href="#chapter-1"/)
  for (const slug of ['first', 'second', 'earliest']) {
    assert.match(article(slug), /<span>AI 产品<\/span>/)
    assert.match(article(slug), /src="\/blog\/assets\/plates\/site-cover.webp"/)
  }
  const rss = read('blog/rss.xml')
  assert.equal(rss.match(/<item>/g).length, 4)
  assert.ok(rss.indexOf('third') < rss.indexOf('second'))
  run()
  assert.equal(read('index.html'), home)
  assert.equal(read('blog/index.html'), index)
  assert.equal(read('blog/rss.xml'), rss)
})

test('untrusted paths cannot supply cover art, and custom category names are escaped', t => {
  const { dir, add, run, read, write } = fixture(t)
  write('outside.png', 'not a cover')
  symlinkSync(join(dir, 'outside.png'), join(dir, 'blog/assets/link.png'))
  add('linked', '2026-12-04', 'cover: /blog/assets/link.png\ncategory: 设计 & <观察>\n')
  add('escaped', '2026-12-05', 'cover: /blog/assets/../../outside.png\n')
  run()
  assert.equal(read('index.html').match(/plates\/site-cover.webp/g).length, 2)
  assert.match(read('blog/index.html'), /data-filter="设计 &amp; &lt;观察&gt;"/)
})

test('publishing stops before writing for invalid metadata, embedded styles, and missing or ambiguous markers', t => {
  const { dir, add, run, read, write } = fixture(t)
  add('draft', '2026-02-30')
  assert.throws(run, /expected title/)
  add('draft', '2026-12-05', 'date: 2026-12-01\n')
  assert.throws(run, /duplicate field/)
  add('draft', '2026-12-05', '', '<style>body{display:none}<\/style>')
  assert.throws(run, /raw HTML/)
  add('draft', '2026-12-05')
  for (const home of ['no markers', read('index.html').repeat(2)]) {
    write('index.html', home)
    assert.throws(run, /marker pair/)
    assert.equal(read('index.html'), home)
    assert.equal(existsSync(join(dir, 'blog/article')), false)
  }
})
