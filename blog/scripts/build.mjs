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
for (const post of posts) {
  post.cover ??= post.html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || ''
}
const seen = new Set()
for (const post of posts) {
  if (!/^[a-z0-9-]+$/.test(post.slug) || seen.has(post.slug) || !post.title || !post.html) throw new Error(`Invalid or duplicate article: ${post.slug}`)
  seen.add(post.slug)
}
posts.sort((a,b) => b.date.localeCompare(a.date))
const socialLinks = [
  {name: 'GitHub', url: 'https://github.com/swording-k'},
  {name: 'X', url: 'https://x.com/swordingk'},
  {name: '知乎', url: 'https://www.zhihu.com/people/f83fc9a0df180a7b55287dd1d70e59f4'},
  {name: '小红书', url: 'https://xhslink.com/m/2VVYcYvNbnB'},
  {name: '抖音', url: 'https://v.douyin.com/VPr9mz7UKg4/'},
  {name: 'B 站', url: 'https://space.bilibili.com/1160700771'},
  {name: '人人都是产品经理', url: 'https://wen.woshipm.com/user/profile/oqka5vf.html'}
]
const shell = (title, body) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Killian 的个人博客：AI、产品、个人 IP 与项目复盘。"><title>${esc(title)} | Killian 的博客</title><link rel="stylesheet" href="/blog/style.css"></head><body><header><a href="/">Killian</a><nav><a href="/">个人主页</a><a href="/blog/">博客</a></nav></header><main>${body}</main><footer><div class="footer-social">${socialLinks.map(link => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.name)}</a>`).join('')}</div><p>© 2026 Killian · <a href="/">killian.com.cn</a></p></footer></body></html>`
for (const post of posts) {
  const dir = path.join(root, 'article', post.slug)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), shell(post.title, `<article><a class="back" href="/blog/">← 返回文章列表</a><h1>${esc(post.title)}</h1><time>${esc(post.date)}</time><div class="article-body">${post.html}</div></article>`))
}
const entries = posts.map(post => {
  const cover = post.cover
    ? `<img src="${esc(post.cover)}" alt="" loading="lazy" decoding="async">`
    : `<div class="cover-fallback"><span aria-hidden="true">K</span><strong>${esc(post.title)}</strong></div>`
  return `<li><a href="/blog/article/${esc(post.slug)}/"><figure class="post-cover">${cover}</figure><div class="post-copy"><time>${esc(post.date)}</time><h2>${esc(post.title)}</h2><p>${esc(post.summary)}</p></div></a></li>`
}).join('\n')
fs.writeFileSync(path.join(root, 'index.html'), shell('文章', `<section class="intro"><p class="eyebrow">KILLIAN'S NOTES</p><h1>文章与思考</h1><p>AI、产品、个人 IP 与项目复盘。这里也是我把散落各处的内容重新沉淀的地方。</p></section><ul class="posts">${entries}</ul>`))
console.log(`Built ${posts.length} articles`)
