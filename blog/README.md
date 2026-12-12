# 博客更新

已迁移的历史文章以 `content/*.json` 保存正文快照；保留原始文章地址中的 slug。新文章在 `content/` 新建英文短横线文件名的 Markdown，例如 `my-new-post.md`：

```md
title: 文章标题
date: 2026-12-10
summary: 一句话摘要

这里开始写正文。
```

在 `blog/` 运行 `npm ci`（首次）和 `npm run build`，生成列表、`article/<slug>/index.html` 与 RSS，同时更新根目录 `index.html` 的 `latest-essays` 标记区。请连同首页一起提交，不手改标记区。正文二、三级标题自动进入目录。封面优先使用 `assets/plates/<slug>.webp` 或 `assets/<slug>/cover.png`，分类与标签在 `scripts/build.mjs` 中配置。图片放到 `assets/`，正文用 `/blog/assets/文件名` 引用。生成文件须和源码一起部署。每次发布公众号或自媒体长文终稿时，从已确认的终稿整理内容、构建并检查文章和配图；按授权随主站推送至 `swording-k/swording-k.github.io` 的 `main` 分支，由 GitHub Pages 部署，并核验线上文章、图片和 RSS。

历史 JSON 是线上 HTML 正文的快照，图片迁移仍需逐篇核对；它不是 Notion 的完整数据备份。`import-snapshot.cjs` 为一次性导入工具，需要既有 NotionNext 的 jsdom。
