import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const content = path.join(root, 'content')
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const site = {
  title: 'Killian 的 AI 产品手记',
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
  const plate = post.slug === 'ai-personal-ip-three-layer-system' ? 'site-cover' : post.slug
  const localCover = fs.existsSync(path.join(root, 'assets', 'plates', plate + '.webp'))
    ? '/blog/assets/plates/' + plate + '.webp'
    : fs.existsSync(path.join(root, 'assets', post.slug, 'cover.png')) && '/blog/assets/' + post.slug + '/cover.png'
  post.cover = localCover || coverMap[post.slug] || post.html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '/blog/assets/site-cover.png'
  post.minutes = Math.max(1, Math.ceil(post.html.replace(/<[^>]*>|\s/g, '').length / 400))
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
const categories = { 'AI Product':'AI 产品', 'Product Notes':'产品思考', 'Personal IP':'个人成长', 'Project Review':'项目复盘' }
const url = post => `/blog/article/${post.slug}/`
const issue = post => String(posts.length - posts.indexOf(post)).padStart(3,'0')
const date = post => `<time datetime="${esc(post.date)}">${esc(post.date.replaceAll('-', '.'))}</time>`
const cover = (post, eager = false, shared = true) => `<span class="plate"${shared ? ` style="view-transition-name:cover-${post.slug}"` : ''}><img src="${esc(post.cover)}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span>`
// Keep short editorial phrases on one line without changing the title in metadata or RSS.
const typeset = text => esc(text).replace(/越来越|通才|ChatGPT|MacBook/g, '<span>$&</span>')
const meta = post => `<div class="post-meta"><span>${categories[post.category]}</span>${date(post)}<span>${post.minutes} 分钟</span></div>`
const theme = `<button class="theme" type="button" aria-label="剑阁夜读" aria-pressed="false">
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
    <path class="moon" d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>
    <g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/></g>
  </svg><span>夜读</span></button>`
const shell = (title, body, post, toc = '') => `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="${esc(post?.summary || site.summary)}">
  <title>${esc(title)} | ${esc(site.title)}</title>
  <script>try{if(localStorage.getItem('killian:reading')==='night')document.documentElement.dataset.theme='night'}catch{}</script>
  <link rel="icon" href="/images/favicon-32x32.png">
  <link rel="alternate" type="application/rss+xml" href="/blog/rss.xml">
  <link rel="stylesheet" href="/js/vendor/lenis.css">
  <link rel="stylesheet" href="/css/journal.css">
  <link rel="stylesheet" href="/blog/style.css?v=20261212">
  <link rel="stylesheet" href="/blog/fontawesome.css">
  <script defer src="/js/gsap.min.js"></script>
  <script defer src="/js/ScrollTrigger.min.js"></script>
  <script defer src="/js/vendor/lenis.min.js"></script>
${post ? '<script src="/blog/assets/blog-engage.js?v=20261212" defer></script>' : ''}
  <script type="module" src="/blog/assets/journal.js"></script>
  <script type="module" src="/js/journal-motion.js"></script>
</head>
<body>
<header class="journal-bar">
  <nav class="wrap" aria-label="主导航">
    <a class="journal-brand" href="/"><svg width="18" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1 15 12 12 20 9 12ZM5 12h14v1H5Zm6 7h2v4h-2Zm-2 3h6v1H9Z"/></svg>Killian Yang</a>
    <a class="journal-back" href="${post ? '/blog/' : '/'}">${post ? '← 全部手记' : '个人主页 ↗'}</a>
    <a class="feed" href="/blog/rss.xml"><i class="fa-solid fa-rss" aria-hidden="true"></i> RSS</a>
${toc ? '<button class="toc-button" aria-expanded="false" aria-controls="contents">目录</button>' : ''}
    ${theme}
  </nav>
${post ? '<div class="blog-progress" aria-hidden="true"><span class="blog-progress-fill"></span></div>' : ''}
</header>
<main class="wrap">${body}</main>
<footer class="wrap">
  <div class="social-grid">${socialCards}</div>
  <p>© 2021–2026 Killian Yang <a href="https://github.com/swording-k">GitHub</a><a href="https://x.com/swordingk">X</a><a href="/blog/rss.xml">RSS</a></p>
</footer>
<dialog class="viewer" aria-label="图片预览"><button aria-label="关闭">×</button><img alt=""><p></p></dialog>
</body></html>`

for (const post of posts) {
  const dir = path.join(root, 'article', post.slug)
  fs.mkdirSync(dir, { recursive: true })
  const links = []
  // Preserve the original Notion anchors and Markdown IDs for incoming links.
  const html = post.html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (match, level, attrs, inner) => {
    const label = inner.replace(/<[^>]*>/g, '').trim()
    if (!label) return match
    const existing = attrs.match(/\sid=["']([^"']+)["']/i)?.[1]
    const id = existing || `chapter-${links.length + 1}`
    links.push(`<a href="#${esc(id)}" class="depth-${level}">${label}</a>`)
    return existing ? match : `<h${level} id="${id}"${attrs}>${inner}</h${level}>`
  })
  const toc = links.length ? `<nav id="contents" class="reading-toc" aria-label="文章目录">
    <h2>文章目录 <small>CONTENTS</small></h2>
    <div class="reading-links"><svg aria-hidden="true" width="20"><path/><circle r="3"/></svg>
      <a href="#opening">开篇</a>${links.join('')}
    </div></nav>` : ''
  const body = `<article>
    <header class="article-head">
      <div class="article-heading">
        <a class="folio" href="/blog/">AI 产品手记　/　Nº ${issue(post)}</a>
        <h1>${typeset(post.title)}</h1>
        <p>${typeset(post.summary)}</p>
        <div class="byline"><img src="/blog/assets/author-avatar.jpg" alt="" width="30" height="30">杨锟 ${meta(post)}</div>
      </div>
      ${cover(post, true)}
    </header>
    <div class="reading">
      ${toc}
      <div class="manuscript">
        <div class="article-body" id="opening">${html}</div>
        <section class="blog-engage" id="blog-engage" data-slug="${post.slug}" data-title="${esc(post.title)}" aria-label="文章互动与留言"></section>
        <a class="return" href="/blog/">← 返回全部手记</a>
      </div>
      <aside class="marginalia">
        <button class="bookmark" type="button"><i class="fa-regular fa-bookmark" aria-hidden="true"></i> 金句书签</button>
        <small>选中正文即可摘录</small>
        <a href="#blog-engage"><i class="fa-regular fa-comment" aria-hidden="true"></i> 留言</a>
      </aside>
    </div>
  </article>`
  fs.writeFileSync(path.join(dir, 'index.html'), shell(post.title, body, post, toc))
}

const [lead] = posts
const entry = post => `<article class="post-card"${post === lead ? " data-lead hidden" : ""} data-category="${post.category}" data-tags="${esc(post.tags.join(' '))}">
  <a href="${url(post)}">${cover(post, false, post !== lead)}
    <div class="post-copy">${meta(post)}<h2>${esc(post.title)}</h2><p>${esc(post.summary)}</p></div>
  </a>
</article>`
const filters = Object.entries(categories).map(([key, label]) => `<button data-filter="${key}" aria-pressed="false">${label}</button>`).join('')
const tags = [...new Set(posts.flatMap(post => post.tags))].map(tag => `<option>${esc(tag)}</option>`).join('')
const index = `<section class="mast">
  <div class="landscape" aria-hidden="true"></div>
  <div class="mast-copy">
    <div class="folio">KILLIAN’S JOURNAL　 /　 VOL. ${lead.date.slice(0,4)}</div>
    <h1>AI 产品手记<span>宝剑</span></h1>
    <p>写下我在做 AI 产品时的选择与判断。</p>
  </div>
</section>
<article class="feature">
  <a href="${url(lead)}">
    ${cover(lead,true)}
    <div class="post-copy">
      <div class="folio">本期精选　 /　 Nº ${issue(lead)}</div>
      <h2>${typeset(lead.title)}</h2>
      <p>${typeset(lead.summary)}</p>
      ${meta(lead)}
      <span class="read">阅读全文 <span>⟶</span></span>
    </div>
  </a>
</article>
<section class="archive" aria-label="手记归档">
  <div class="tools">
    <div class="filters"><button data-filter="" aria-pressed="true">全部 <sup>${posts.length}</sup></button>${filters}</div>
    <select aria-label="按标签筛选"><option value="">全部标签</option>${tags}</select>
    <div class="views">
      <button data-view="shelf" aria-pressed="true" aria-label="书架视图" title="书架"><i class="fa-solid fa-grip" aria-hidden="true"></i></button>
      <button data-view="list" aria-pressed="false" aria-label="列表视图" title="列表"><i class="fa-solid fa-list" aria-hidden="true"></i></button>
    </div>
  </div>
  <output class="result-count" aria-live="polite"></output>
  <div class="entries" data-layout="shelf">${posts.map(entry).join('\n')}</div>
  <p class="empty" hidden>没有符合条件的手记。<button>清除筛选</button></p>
</section>`
fs.writeFileSync(path.join(root, 'index.html'), shell('文章', index))

// Keep the home page static, including direct links when JS is disabled.
const homePath = path.join(root, '..', 'index.html')
const home = fs.readFileSync(homePath, 'utf8')
const region = /<!-- latest-essays:start -->[\s\S]*?<!-- latest-essays:end -->/
if (!region.test(home)) throw new Error('Missing latest-essays markers in index.html')
const selection = posts.slice(0,3).map(post => `<a href="${url(post)}" data-cursor-label="READ ESSAY" data-cursor-state="blog">
                    ${cover(post)}${date(post)}
                    <h3>${typeset(post.title)}</h3><p>${esc(post.summary)}</p>
                </a>`).join('\n                ')
const latest = `<!-- latest-essays:start -->
        <section class="essays section-shell" id="essays">
            <div class="container">
                <div class="essay-heading"><h2>近期手记</h2><em>Latest Essays</em><a href="/blog/">全部 ${posts.length} 篇　↗</a></div>
                <div class="essay-strip">
                ${selection}
                </div>
            </div>
        </section>
        <!-- latest-essays:end -->`
fs.writeFileSync(homePath, home.replace(region, () => latest))
const rssItems = posts.map(post => `<item><title>${esc(post.title)}</title><link>https://killian.com.cn/blog/article/${esc(post.slug)}/</link><guid isPermaLink="true">https://killian.com.cn/blog/article/${esc(post.slug)}/</guid><pubDate>${new Date(post.date).toISOString()}</pubDate><description>${esc(post.summary)}</description></item>`).join('')
fs.writeFileSync(path.join(root, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.title)}</title><link>https://killian.com.cn/blog/</link><description>${esc(site.summary)}</description>${rssItems}</channel></rss>`)
console.log(`Built ${posts.length} articles`)
