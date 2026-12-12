# Killian Yang — Personal Site & Blog

杨锟（Killian Yang / 宝剑）的个人主站与独立静态博客：

- 个人主站：[https://killian.com.cn](https://killian.com.cn)
- 独立博客：[https://killian.com.cn/blog/](https://killian.com.cn/blog/)（RSS：[https://killian.com.cn/blog/rss.xml](https://killian.com.cn/blog/rss.xml)）

主站采用无前端打包步骤的纯静态架构，呈现个人定位、能力矩阵、对外承接方向（FDE 实战辅导与业务部署 / AI 产品原型与全栈开发）、3D 翻页作品册、生活切片与联系方式；`blog/` 子目录内置基于 Markdown 的轻量静态博客生成器，并搭配 `api/` 下的 Vercel Serverless 函数提供免登录博客互动能力。

## 快速开始

### 本地预览主站与博客

```bash
python3 -m http.server 8080 --bind 127.0.0.1
# 主站：http://127.0.0.1:8080/
# 博客：http://127.0.0.1:8080/blog/
```

### 运行回归测试（Node.js 22+）

```bash
node --test tests/*.test.mjs
```

### 更新独立博客

新文章放至 `blog/content/<slug>.md`（配图放 `blog/assets/`，正文用 `/blog/assets/<文件名>` 引用），详见 [blog/README.md](blog/README.md)：

```bash
cd blog
npm ci        # 首次需要
npm run build # 同步首页近期手记，生成列表、文章页与 rss.xml
```

## 代码结构

| 路径 | 职责 |
| --- | --- |
| `index.html` | 主站页面结构、能力矩阵、对外承接方向、作品条目（书册唯一内容源）与联系入口 |
| `css/` | 剑阁背景（`sword-hall-home.css`）、主体样式（`style.css`）、去模板化编辑排版与材质（`sword-motion-upgrade.css`）、作品册样式（`portfolio-book.css`）与侧边章节目录（`leibox/sailing-toc.css`） |
| `js/` | 语义化宝剑光标与动态 Hover Label（`sword-cursor.js`）、GSAP ScrollTrigger 编排（`sword-scroll-motion.js`）、五声音阶 Web Audio 轻音律（`sword-audio.js`）、3D/触屏双模式作品册（`portfolio-book.js`、`portfolio-book-3d.js`、`mobile-book.js`）、生活照轮播（`life-carousel.js`）与导航状态（`main.js`） |
| `blog/` | 独立静态博客：`content/`（Markdown 与历史快照）、`assets/`（配图与互动脚本 `blog-engage.js`）、`scripts/build.mjs`（构建脚本）、生成的 `index.html` / `article/<slug>/index.html` / `rss.xml` |
| `api/` | Vercel Serverless 接口：`blog-engage.js`（免登录击节留痕、同行者读完计数、防刷留言，单次 Lua `EVAL` 原子写库）、`visit.js`、`inscription.js`、`status.js`（全部支持 `killian.com.cn` CORS 与未配 KV 时优雅降级） |
| `tests/` | Node 内置单元测试，覆盖目录契约、编辑排版与博客链接守卫、互动 API 协议与限流、素材引用及几何逻辑 |
| `docs/` | 作品文案与公开数据核对约定（`portfolio-catalog-content.md`）、[前端动效工作流](docs/frontend-motion-workflow.md) 与素材来源记录 |
| `assets/`、`images/`、`files/` | 视觉背景、作品截图、图标、二维码（含 `qrcode-blog-site.png`）与简历 PDF |

`files/resume-yangkun-ai-product-engineer.pdf` 当前对应 2026-10-29 版《杨锟 - AI产品经理 / AI应用工程师》。更新简历时保留此路径，并同步修改 `index.html` 的 `?v=` 查询串。

## 作品册与移动端设计

- **桌面端**：作品区接近视口时按需加载 Three.js 三维翻页作品册；静止页用原生 DOM 投射文字，卷曲翻页时使用高清晰 mipmap Canvas 纹理。
- **触屏 / 微信内置浏览器**：统一走轻量原生 DOM 书页，不加载 WebGL，不拦截纵向滚动，也不按 UA 做特殊分流，确保手机端手势顺滑、文字锐利。

## 部署与环境变量

- **静态托管**：GitHub Pages 从 `main` 分支自动构建发布，根目录 `CNAME` 绑定 `killian.com.cn`。
- **博客互动与可选 API**：同仓库自动部署至 Vercel 并绑定自有子域名（`https://api.killian.com.cn/api/`）。在 Vercel 项目环境变量中配置以下任一组即可开启全网持久化（未配置时自动降级，不影响静态浏览）：
  - `KV_REST_API_URL` + `KV_REST_API_TOKEN`（Vercel KV），或
  - `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`（Upstash Redis）
  - `OWNER_STATUS_TOKEN`（可选，仅用于站长状态写入）

## 依赖与许可

主站运行时无 npm 构建依赖，仓库内 vendored 文件包括：

- Three.js r160（MIT，`js/vendor/three.LICENSE`）
- GSAP 3.15 + ScrollTrigger（`js/`）
- [Lenis 1.3.30](https://github.com/darkroomengineering/lenis)（MIT，`js/vendor/lenis.LICENSE`），由 `js/journal-motion.js` 接入 GSAP 时钟。触屏和减少动态效果模式使用浏览器原生滚动。
- [LeiBox sailing-toc](https://leibox.pantoria.cn/docs/animations/sailing-toc) 的 Vanilla 版轨道与弹簧算法适配于 `js/leibox/sailing-toc/`。原设计参考 [Emir Ayaz](https://x.com/emirayaz/status/2113414926911881647/video/1)，目录未提供统一授权，保留来源及设计署名。
- 博客静态构建脚本位于 `blog/`（仅本地构建期使用 `blog/package.json` 依赖）

© 2026 Killian Yang. 页面文案与原创项目素材保留所有权利；第三方仓库和产品链接归各自所有者。
