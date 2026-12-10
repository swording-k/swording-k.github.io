import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const content = path.join(root, 'content')
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const files = fs.readdirSync(content).filter(f => /\.(json|md)$/.test(f))
const posts = files.map(file => {
  const text = fs.readFileSync(path.join(content, file), 'utf8')
  if (file.endsWith('.json')) return JSON.parse(text)
  // New Markdown articles start with three metadata lines, followed by a blank line.
  const match = text.match(/^title: (.+)\r?\ndate: (\d{4}-\d{2}-\d{2})\r?\nsummary: (.*)\r?\n\r?\n([\s\S]*)$/)
  if (!match) throw new Error(`Invalid article metadata: ${file}`)
  return {slug: file.slice(0, -3), title: match[1], date: match[2], summary: match[3], html: marked.parse(match[4])}
})
const seen = new Set()
for (const post of posts) {
  if (!/^[a-z0-9-]+$/.test(post.slug) || seen.has(post.slug) || !post.title || !post.html) throw new Error(`Invalid or duplicate article: ${post.slug}`)
  seen.add(post.slug)
}
posts.sort((a,b) => b.date.localeCompare(a.date))
const shell = (title, body) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Killian 的博客</title><link rel="stylesheet" href="/blog/style.css"></head><body><header><a href="/">Killian</a><nav><a href="/">个人主页</a><a href="/blog/">博客</a></nav></header><main>${body}</main><footer>© Killian</footer></body></html>`
for (const post of posts) {
  const dir = path.join(root, 'article', post.slug)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), shell(post.title, `<article><a class="back" href="/blog/">← 返回文章列表</a><h1>${esc(post.title)}</h1><time>${esc(post.date)}</time><div class="article-body">${post.html}</div></article>`))
}
const entries = posts.map(p => `<li><a href="/blog/article/${esc(p.slug)}/"><time>${esc(p.date)}</time><h2>${esc(p.title)}</h2><p>${esc(p.summary)}</p></a></li>`).join('\n')
fs.writeFileSync(path.join(root, 'index.html'), shell('文章', `<section class="intro"><p class="eyebrow">KILLIAN'S NOTES</p><h1>文章与思考</h1><p>记录 AI、产品、创作与生活。</p></section><ul class="posts">${entries}</ul>`))
console.log(`Built ${posts.length} articles`)
