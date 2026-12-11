# 前端设计与动效工作流

源自「少年创想家」官网的 `docs/FRONTEND-WORKFLOW.md` 与 `docs/MOTION-LIBS.md`，针对本仓库的静态站点和现有作品册整理。目标是让动效帮助访客理解作品与页面层级，同时保留个人网站已有的视觉语言。

## 开始前

1. 打开真实页面，分别检查桌面和手机，明确要解决的具体体验问题；先确定内容、留白、可读性与主要操作。
2. 每个问题找一两个真实参考，写清要借鉴的交互或转场。需要特色效果时优先查现成组件及原始实现，确认许可、依赖、体积和移动端表现；不要把 CSS 仿制品当成原组件。
3. 先检查本站已有能力：CSS、浏览器 API、GSAP / ScrollTrigger、Three.js，以及现有桌面三维作品册和移动端原生书页。只在确有必要时引入新库。
4. 每次完成一条交互链路，定义触发、加载、进行、结束、退出和失败回退；作品册需保持目录、翻页、外链与移动端手势可用。支持键盘和 `prefers-reduced-motion`，离屏动画应暂停，销毁组件时释放资源。
5. 在真实浏览器检查 390、768、1440 像素，关注首帧、慢网、重复进入、交互、控制台错误、横向溢出和减少动态效果。移动微信与 Safari 的触控和性能仍需真机验证。记录实际组件版本、来源、授权和验收结果。

视觉改动先以可运行的本地预览检查，不要为了展示动效破坏阅读或照搬少年创想家的品牌样式。按具体任务选择当前环境实际可用的设计或动效工具；原工作流提到的 `leibox`、`gsap-scrolltrigger` 等 skill 不代表已安装。

## 动效资源与借鉴

| 资源 | 少年创想家中的用途 / 对本站的启发 | 使用条件 |
| --- | --- | --- |
| [LeiBox](https://leibox.pantoria.cn/components) | BlueFlutedGlass 开场、CardSwap 卡片、AsciiSharks 字符背景、Deep Agent 交互组件 | 先查看具体组件源码、依赖和授权；BlueFlutedGlass 的原始设计许可尚未核实。AsciiSharks 上游为 [MIT](https://github.com/stackedlol/ascii-sharks)。 |
| [GSAP / ScrollTrigger](https://gsap.com/) | 章节衔接、滚动覆盖与有节奏的内容入场 | 本站已引入，先复用本地版本；核对实际版本与许可。 |
| [Codrops Seam Transitions](https://tympanus.net/Demos/SeamTransitions/) | 参考章节边缘覆盖与连续滚动节奏 | 确认示例源码及素材许可后再复用。 |
| [Dissolve](https://dissolve.rselmi.com/) | 参考扫光、展开、作品查看等交互 | 部分组件可能收费；具体版本及许可须重新核对。 |
| [Swup](https://swup.js.org/getting-started/demos/)、[Barba.js](https://barba.js.org/docs/advanced/hooks/) | 多页面转场、历史记录与返回状态 | 本站目前是单页，不因参考而引入；有真实多页链路时再评估。 |
| [View Transitions](https://developer.chrome.com/docs/web-platform/view-transitions/cross-document) | 浏览器原生的页面或元素过渡 | 检查目标浏览器支持并提供普通导航回退。 |
| [Rare UI](https://www.rareui.com/)、[Recent](https://recent.design/)、[Hoverstat.es](https://www.hoverstat.es/) | 作品展示、整站排版和交互参考 | 参考视觉与体验；使用具体代码或素材前核对许可。 |

## 原项目源码位置

本机的少年创想家仓库位于 `/Users/baojian/Documents/ChatGPT/三日线下营/shaonian-makers-site`。组件源码分别在 `site/components/`、`site/components-src/`，运行资源在 `site/public/components/`，集成代码在 `site/public/site.js`；重建部分组件使用 `site/build-motion.mjs`。原项目的 `docs/MOTION-LIBS.md` 记录更完整的状态和授权线索，移植前应重新检查当前分支和文件。上述组件尚未被复制或接入本站。
