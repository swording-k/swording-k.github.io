# 发布手记

运营 bot 只需新增 `blog/content/<slug>.md` 和配图。**严禁手改生成 HTML、RSS、首页手记区、CSS 或 JS**。分类、标签、封面都写在文章头部，无需编辑构建脚本。历史文章保留在 `content/*.json`，包含原文快照和出版信息。

## 复制模板

文件名用小写英文、数字及短横线，和已发布的 Markdown 或 JSON 不得重名。下面这份可以保存为 `blog/content/product-field-notes.md`。发布前换成已确认的标题、日期、摘要和正文。

```md
---
title: 一次访谈让我改掉了产品的第一屏
date: 2026-12-12
summary: 三位新用户都在同一个地方停住，我重新画了上手流程。
category: AI 产品
tags: 用户访谈, 产品设计
cover: /blog/assets/product-field-notes/cover.webp
---

第一段直接进入正文。

## 访谈现场

这里写观察与细节。

### 一个容易忽略的动作

> 这里可以引用访谈原话。
```

- 两行 `---` 之间每行一个字段。`title`、`date`、`summary` 必填，日期写实际发布日，格式为 `YYYY-MM-DD`。摘要建议一句话。不要加重复字段、多行 YAML 或数组。
- `category` 默认「AI 产品」，优先用「AI 产品」「产品思考」「个人成长」「项目复盘」。新分类会自动进入筛选栏。`tags` 可省略，按英文或中文逗号拆分、去重，标签内可以有空格。
- `cover` 可省略。推荐横版 16∶9、1600 × 900 的 WebP，主体居中，四周为不同裁切留白。图片放在 `blog/assets/<slug>/`，写以 `/blog/assets/` 开头的站内路径。缺图、外链和越界路径自动使用 `/blog/assets/plates/site-cover.webp`。
- 正文从段落开始，二、三级标题自动生成目录。插图写成 `![说明](/blog/assets/product-field-notes/scene.webp)`。链接用站内绝对路径、`#` 锚点或完整 HTTPS 地址。不要嵌入 HTML、样式或脚本。

## 构建与验收

在仓库根目录首次运行 `npm ci --prefix blog`，依赖锁文件变动时重新执行。之后每次发文只需运行以下命令。

```sh
node blog/scripts/build.mjs
node --test tests/*.test.mjs
git diff --stat
git status --short
```

一次构建生成 `blog/index.html`、全部 `blog/article/<slug>/index.html` 和 `blog/rss.xml`，并按日期倒序、同日按 slug 升序更新根目录 `index.html` 的最新三篇。只改 `<!-- latest-essays:start -->` 与 `<!-- latest-essays:end -->` 之间的内容。标记重复、缺失或顺序错误会在写文件前终止。重复构建不会追加卡片。

检查首页三张卡片、博客筛选、文章署名、目录与配图。测试失败先修文章源文件，再构建。模板出错要交给维护者修复。将文章、配图和所有生成结果一起提交。仅在获得发布授权后部署至 `swording-k/swording-k.github.io` 的 GitHub Pages，并核验线上链接、图片与 RSS。

`import-snapshot.cjs` 是一次性历史迁移工具，日常发文无需运行。历史快照仅保存已发布正文，不是完整的 Notion 数据备份。
