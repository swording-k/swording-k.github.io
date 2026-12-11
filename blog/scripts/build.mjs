import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const content = path.join(root, 'content')
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const site = {
  title: 'Killian 的 AI 产品手记',
  subtitle: 'AI 产品经理 / AI 应用工程师',
  bio: '把项目、复盘和个人 IP 搭建过程长期沉淀下来。',
  summary: 'AI 产品思考、项目复盘、个人 IP 搭建与应用开发记录。'
}
const socialLinks = [
  {name: '微信公众号', handle: '宝剑的 AI 产品笔记', icon: 'fa-brands fa-weixin', qr: '/blog/assets/wechat-official.jpg'},
  {name: '小红书', handle: '宝剑', icon: 'fa-solid fa-book', url: 'https://xhslink.com/m/2VVYcYvNbnB'},
  {name: '抖音', handle: '@ 宝剑', icon: 'fa-brands fa-tiktok', url: 'https://v.douyin.com/VPr9mz7UKg4/'},
  {name: 'B 站', handle: '宝剑Killian', icon: 'fa-brands fa-bilibili', url: 'https://space.bilibili.com/1160700771'},
  {name: '个人主页', handle: 'killian.com.cn', icon: 'fa-solid fa-link', url: '/'}
]
const files = fs.readdirSync(content).filter(f => /\.(json|md)$/.test(f))
const posts = files.map(file => {
  const text = fs.readFileSync(path.join(content, file), 'utf8')
  if (file.endsWith('.json')) return JSON.parse(text)
  // New Markdown articles start with three metadata lines, followed by a blank line.
  const match = text.match(/^title: (.+)\r?\ndate: (\d{4}-\d{2}-\d{2})\r?\nsummary: (.*)\r?\n\r?\n([\s\S]*)$/)
  if (!match) throw new Error(`Invalid article metadata: ${file}`)
  return {slug: file.slice(0, -3), title: match[1], date: match[2], summary: match[3], html: marked.parse(match[4])}
})
const categoryMap = {
  'ai-education-and-value': 'Personal IP', 'generalist-product-talk': 'Personal IP', 'high-agency-dan-koe': 'Product Notes',
  'chatgpt-plus-warning': 'Product Notes', 'wealth-freedom-young-people': 'Project Review', 'api-key-theft-llmjacking': 'Project Review',
  'magpie-aihot-token-freedom': 'Product Notes', 'workisland': 'AI Product', 'deepseek-harness': 'AI Product',
  'national-fitness-plan-thoughts': 'Personal IP', 'ai-digital-employee-workflow-gap': 'Product Notes',
  'workbuddy-agent-product-thinking': 'Product Notes'
}
const tagMap = {
  'ai-education-and-value': ['AI', '个人IP'], 'generalist-product-talk': ['AI', '个人IP'], 'high-agency-dan-koe': ['AI', '个人IP'],
  'chatgpt-plus-warning': ['AI'], 'wealth-freedom-young-people': ['AI'], 'api-key-theft-llmjacking': ['AI'],
  'magpie-aihot-token-freedom': ['AI', '自媒体'], 'workisland': ['AI', '自媒体'], 'deepseek-harness': ['AI'],
  'national-fitness-plan-thoughts': ['个人IP', '自媒体'], 'ai-digital-employee-workflow-gap': ['AI'],
  'workbuddy-agent-product-thinking': ['AI']
}
const coverMap = {
  'ai-education-and-value': '/blog/assets/ai-education-and-value.jpg',
  'generalist-product-talk': '/blog/assets/generalist-product-talk/cover.png',
  'high-agency-dan-koe': '/blog/assets/high-agency-dan-koe/cover.png',
  'chatgpt-plus-warning': '/blog/assets/chatgpt-plus-warning.png',
  'wealth-freedom-young-people': '/blog/assets/wealth-freedom-young-people/cover.jpg',
  'api-key-theft-llmjacking': '/blog/assets/api-key-theft-llmjacking/cover.png',
  'magpie-aihot-token-freedom': '/blog/assets/magpie-aihot-token-freedom/cover.png',
  'workisland': '/blog/assets/workisland/cover.png',
  'deepseek-harness': '/blog/assets/deepseek-harness/cover.png',
  'national-fitness-plan-thoughts': '/blog/assets/national-fitness-plan-thoughts/cover.png',
  'ai-digital-employee-workflow-gap': '/blog/assets/ai-digital-employee-workflow-gap/cover.png',
  'workbuddy-agent-product-thinking': '/blog/assets/workbuddy-agent-product-thinking/cover.png'
}
for (const post of posts) {
  post.cover = coverMap[post.slug] || post.html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '/blog/assets/site-cover.png'
  post.category = categoryMap[post.slug] || 'Product Notes'
  post.tags = tagMap[post.slug] || ['AI']
}
const seen = new Set()
for (const post of posts) {
  if (!/^[a-z0-9-]+$/.test(post.slug) || seen.has(post.slug) || !post.title || !post.html) throw new Error(`Invalid or duplicate article: ${post.slug}`)
  seen.add(post.slug)
}
posts.sort((a,b) => b.date.localeCompare(a.date))
const socialCards = socialLinks.map(link => link.qr
  ? `<button class="social-card" type="button" data-qr="${esc(link.qr)}" data-name="${esc(link.name)}" data-handle="${esc(link.handle)}"><i class="${link.icon}" aria-hidden="true"></i><span><strong>${esc(link.name)}</strong><small>${esc(link.handle)}</small></span></button>`
  : `<a class="social-card" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer"><i class="${link.icon}" aria-hidden="true"></i><span><strong>${esc(link.name)}</strong><small>${esc(link.handle)}</small></span></a>`
).join('')
const hero = `<header class="site-hero"><img src="/blog/assets/site-cover.png" alt="" class="site-hero-bg"><div class="site-hero-inner"><a href="/" class="site-author"><img src="/blog/assets/author-avatar.jpg" alt="Killian"><span><small>KILLIAN / AI PRODUCT NOTES</small><strong>${esc(site.title)}</strong><em>${esc(site.subtitle)}<br>${esc(site.bio)}</em><p>${esc(site.summary)}</p></span></a><aside><span>MARKDOWN 写作 · GITHUB PAGES 发布</span><div class="hero-icons"><a href="https://github.com/swording-k" target="_blank" rel="noopener noreferrer" title="GitHub"><i class="fa-brands fa-github"></i></a><a href="https://x.com/swordingk" target="_blank" rel="noopener noreferrer" title="X"><i class="fa-brands fa-x-twitter"></i></a><a href="/blog/rss.xml" title="RSS"><i class="fa-solid fa-rss"></i></a></div></aside></div></header>`
const shell = (title, body, description = 'AI 产品思考、项目复盘、个人 IP 搭建与应用开发记录。', extraHead = '') => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(description)}"><title>${esc(title)} | ${esc(site.title)}</title><link rel="stylesheet" href="/blog/style.css?v=20261211-2"><link rel="stylesheet" href="/blog/fontawesome.css">${extraHead}<script>document.addEventListener('click',e=>{const card=e.target.closest('[data-qr]');if(!card)return;const dialog=document.createElement('div');dialog.className='qr-dialog';dialog.innerHTML='<div><button type="button" aria-label="关闭">×</button><img alt="微信公众号二维码" src="'+card.dataset.qr+'"><div><strong>'+card.dataset.name+'</strong><small>'+card.dataset.handle+'</small><p>手机微信扫码关注</p></div></div>';dialog.addEventListener('click',e2=>{if(e2.target===dialog||e2.target.matches('button'))dialog.remove()});document.body.appendChild(dialog)})</script></head><body>${hero}<nav class="site-nav"><a href="/">首页</a><a href="/blog/">文章</a><a href="/blog/rss.xml">RSS</a><a href="https://github.com/swording-k" target="_blank" rel="noopener noreferrer">GitHub</a></nav><main>${body}</main><footer><section class="social-grid">${socialCards}</section><p>© 2021–2026 Killian · <a href="/">killian.com.cn</a></p></footer></body></html>`
for (const post of posts) {
  const dir = path.join(root, 'article', post.slug)
  fs.mkdirSync(dir, { recursive: true })
  const engageMount = `<section class="blog-engage" id="blog-engage" data-slug="${esc(post.slug)}" data-title="${esc(post.title)}" aria-label="文章互动与留言"></section>`
  const engageScript = `<script src="/blog/assets/blog-engage.js?v=20261211-3" defer></script>`
  fs.writeFileSync(path.join(dir, 'index.html'), shell(post.title, `<div class="blog-progress" aria-hidden="true"><span class="blog-progress-fill"></span></div><article><a class="back" href="/blog/">← 返回文章列表</a><figure class="article-cover"><img src="${esc(post.cover)}" alt=""></figure><h1>${esc(post.title)}</h1><div class="article-meta"><span><i class="fa-regular fa-user"></i>Killian</span><span><i class="fa-regular fa-clock"></i>${esc(post.date)}</span><span><i class="fa-regular fa-folder"></i>${esc(post.category)}</span><span>${post.tags.map(tag => esc(tag)).join(' / ')}</span></div><div class="article-body">${post.html}</div>${engageMount}<section class="article-social"><h2>找到我</h2><div>${socialCards}</div></section></article>`, post.summary, engageScript))
}
const entries = posts.map(post => `<article class="post-card"><a class="post-cover" href="/blog/article/${esc(post.slug)}/"><img src="${esc(post.cover)}" alt="" loading="lazy" decoding="async"></a><div class="post-copy"><h2><a href="/blog/article/${esc(post.slug)}/">${esc(post.title)}</a></h2><div class="post-meta"><span><i class="fa-regular fa-user"></i>Killian</span><span><i class="fa-regular fa-clock"></i>${esc(post.date)}</span><span><i class="fa-regular fa-folder"></i>${esc(post.category)}</span>${post.tags.map(tag => `<span>${esc(tag)}</span>`).join('')}</div><p>${esc(post.summary)}...</p><a class="read-more" href="/blog/article/${esc(post.slug)}/">阅读全文 <i class="fa-solid fa-angle-right"></i></a></div></article>`).join('\n')
fs.writeFileSync(path.join(root, 'index.html'), shell('文章', `<section class="intro"><h1>文章与思考</h1><p>AI、产品、个人 IP 与项目复盘。这里也是我把散落各处的内容重新沉淀的地方。</p></section>${entries}`))
const rssItems = posts.map(post => `<item><title>${esc(post.title)}</title><link>https://killian.com.cn/blog/article/${esc(post.slug)}/</link><guid isPermaLink="true">https://killian.com.cn/blog/article/${esc(post.slug)}/</guid><pubDate>${new Date(post.date).toISOString()}</pubDate><description>${esc(post.summary)}</description></item>`).join('')
fs.writeFileSync(path.join(root, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.title)}</title><link>https://killian.com.cn/blog/</link><description>${esc(site.summary)}</description>${rssItems}</channel></rss>`)
console.log(`Built ${posts.length} articles`)
