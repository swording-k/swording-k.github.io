// One-time import of the owner's previously captured, published NotionNext pages.
// Run with NODE_PATH pointing to the existing NotionNext dependencies.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')
const { JSDOM } = require('jsdom')
const root = path.resolve(__dirname, '..')
const source = process.argv[2]
if (!source) throw new Error('Provide the directory containing captured article HTML')
const failures = []
for (const file of fs.readdirSync(source).filter(f => f.endsWith('.html'))) {
  const slug = file.slice(0, -5)
  const doc = new JSDOM(fs.readFileSync(path.join(source, file), 'utf8')).window.document
  const body = doc.querySelector('main.notion')
  const data = JSON.parse(doc.querySelector('#__NEXT_DATA__').textContent).props.pageProps.post
  if (!body || !data?.title) throw new Error(`Missing article: ${file}`)
  body.querySelectorAll('script,iframe,.notion-viewport,.notion-hash-link').forEach(e => e.remove())
  for (const link of body.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href')
    const match = href.match(/^https:\/\/baojian-notionnext-blog\.vercel\.app\/article\/([a-z0-9-]+)\/?$/)
    if (match) link.setAttribute('href', `/blog/article/${match[1]}/`)
  }
  for (const img of body.querySelectorAll('img')) {
    const url = img.getAttribute('src')
    if (!url || !/^https?:\/\//.test(url)) { failures.push(`${slug}: ${url}`); continue }
    const hash = crypto.createHash('sha256').update(url).digest('hex').slice(0, 20)
    const target = path.join(root, 'assets', hash)
    try {
      execFileSync('curl', ['-fsSL', '--max-time', '25', url, '-o', target], { stdio: 'pipe' })
      const type = execFileSync('file', ['--brief', '--mime-type', target], { encoding: 'utf8' }).trim()
      const ext = {'image/jpeg':'.jpg', 'image/png':'.png', 'image/webp':'.webp', 'image/gif':'.gif', 'image/svg+xml':'.svg'}[type]
      if (!ext) throw new Error(`Unsupported image type ${type}`)
      fs.renameSync(target, target + ext)
      img.setAttribute('src', `/blog/assets/${hash}${ext}`)
      img.removeAttribute('srcset')
    } catch { failures.push(`${slug}: ${url}`) }
  }
  const article = { slug, title: data.title, date: data.date?.start_date || '', summary: data.summary || '', html: body.innerHTML }
  fs.writeFileSync(path.join(root, 'content', `${slug}.json`), JSON.stringify(article, null, 2) + '\n')
}
if (failures.length) { console.error('Image downloads failed:\n' + failures.join('\n')); process.exitCode = 1 }
