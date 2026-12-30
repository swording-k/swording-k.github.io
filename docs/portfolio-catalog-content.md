# 作品册分类与内容维护

原始项目文章仍是单一内容源。文章的 `data-book-category` 决定目录分组，书页按分类稳定排序，原始列表不重排。

介绍规则（2026-10-29 起）：第一段先讲产品——它是什么、解决什么问题、哪一点值得试，控制在 90 字以内（优先 50–80 字）；完全属于本人的项目不写“我做了某某”，也不使用“全链路由我完成”一类自述。开源/协作项目可在展开段落用一两句说明担任的角色。展开介绍只保留产品细节与体验方式，不写职责清单。

分类为个人产品、开源贡献、黑客松作品、工具与内容。新增作品时，沿用原文章结构并填写分类即可加入；未知分类暂归工具与内容。

## 2026-12-30 艾志恒 Asen 人物档案

新增《人物开荒》互动人物志 Vol.01「艾志恒 Asen 人物档案」（https://killian.com.cn/asen/，仓库 https://github.com/swording-k/asen），归类为「工具与内容」，位于 Codex Pet Collection 之后。内容整理源自抖音 / B 站博主「阿菲是Afee」《人物开荒》54 页图文与六集长视频，卡片图标 `images/asen-archive-icon.jpg` 取自网易云音乐官方艺人页肖像。

## 2026-12-24 Gaze 开源贡献

新增 Gaze（Mac 人脸解锁应用，[OwenCope/Gaze](https://github.com/OwenCope/Gaze)），归类为开源贡献，排在 Atoll、MineRadio 之后第三位。只写已合并的两个修复 PR，不冒充自己作品：[#105](https://github.com/OwenCope/Gaze/pull/105) 修新克隆构建（可选虹膜模型占位导致 coremlc 中断，改走像素瞳孔兜底）；[#106](https://github.com/OwenCope/Gaze/pull/106) 修刘海胶囊尺寸 / 形状切换时几何不刷新。均于 2026-12-20 合并。卡片按钮依次为 PR #105、PR #106、GitHub 仓库；未新增图标素材，书页左页只显示类目、标题与标签。

## 2026-11-27 少年创想家官网

新增少年创想家官网，展示青少年 AI 教育网站的品牌、交互和动效设计；品牌图来自本机官网仓库的 `site/public/assets/brand-wave.png`，官网入口为 https://youngmakers.com.cn/。前端动效经验整理在 [前端设计与动效工作流](frontend-motion-workflow.md)。

## 2026-11-12 MineRadio 与移动端入口

书页左下角优先展示可追溯的项目成果，再放平台、技术等标签。下载次数不等于独立用户数，团队项目数据不算作个人客户端数据。2026-11-12 核对：

- Codex Theme Creator：[官网统计脚本](https://swording-k.github.io/codex-theme-creator/site.js) 合计公开 GitHub Releases 的 dmg、exe、msi、zip 下载次数，共 177 次。
- MineRadio：[原项目仓库](https://github.com/XxHuberrr/Mineradio-paused) 11,403 Stars；[项目账号发布的抖音视频](https://www.douyin.com/video/7654826766774635802) 公开页面快照显示 19.6 万粉丝。书页使用保守取整值，前端不请求第三方计数。

用户确认公开加入 MineRadio，归类为开源贡献，注明以 iOS 客户端开发者身份加入团队，负责 iPhone / iPad 客户端。产品介绍以 https://mineradio.cn/ 为来源；项目源码链接使用官网提供的 https://github.com/XxHuberrr/Mineradio 。官方 MR 图标来自 iOS 工程保留的官网素材，原始来源为 https://mineradio.cn/images/inline/inline-02.png 。暂不展示 App Store 下载按钮和未经核对的流量数据。

卡片在「产品官网」「项目源码」之外，补充 iOS 内测入口：https://testflight.apple.com/join/75MbmCZP 。该链接由用户提供，标注为 TestFlight 内测，仅面向 iOS 用户；沿用 `button-ghost` 样式，与现有按钮并列。

桌面显示可翻页的立体书；手机统一显示原生文字书页，翻页过程不加载 WebGL，也不区分微信与 Safari。纸面按钮的可见文字、底色与透明点击区域共用同一套坐标。手机在书下方另有原生操作入口。开源贡献按 Atoll、MineRadio 排列；MineRadio 展示 iOS AppIcon 的正式黑底版本。

## 2026-10-29 介绍模式改版与 MEME lab 入口

- 11 个作品的第一段全部改为产品介绍，先给定位和一个具体钩子；个人项目删除第一人称与职责自述。FitGenius 的“我的角色”栏改为“适合谁”，“Role”状态改为“Platform”，“不做大段 AI 聊天”改为只约束回复长度，避免与已上线的 AI 助手对话冲突；动作识别改为“拍一段再分析”，不写成实时跟练。
- Atoll、WorkIsland 的产品介绍之后保留一段“参与方式”，分别说明 Collaborator 与团队核心成员角色，不展开成任务清单。Atoll 的下载与 Star 数只保留在项目标签中，介绍段不再重复。
- 项目标题使用 `MEME lab`，副标题保留 `怪相馆 · 动态表情包`，目录写作 `MEME lab（怪相馆）`；目录搜索同时匹配标题、分类与副标题，因此搜索“怪相馆”仍能定位。卡片补充网页版、GitHub、微信小程序码与“微信搜索「怪相馆」”引导。二维码为用户提供的正式小程序码，只加白边留出扫码静区，未改动码图内容。
- LoveCourt 补充小作文 / 恋爱法庭 / 和好卡 / 真心话大冒险；最后的书店补充 24 本书、四种结局与一周目时长；电竞、Pets、博客与 AI Job Notes 保留来源可核对的产品事实，并去掉重复的分类罗列。
- 本轮新增 `images/qrcode-wechatmemelab.png`（320×320，约 69KB）；未新增框架或网络运行时。
- 小程序公开可搜索状态采用所有者 2026-10-29 的口头确认；WechatMemeLab 仓库截至 2026-10-28 的文档仍记录提审/发布待完成。正式对外宣传前，所有者应再确认小程序已公开上架、二维码为公开版而非验收码。

## 资料与来源（2026-10-22 起，2026-10-29 更新）

- FitGenius：工程 README、AGENTS 中的训练/饮食、Apple Vision、Watch、CloudBase；产品事实以已上架版本为准，不再写开发流程自述。
- WorkIsland：当前 README 的本地工作界面、审批/提问/完成及回源功能；团队核心成员，不写成独立创建。
- Atoll：README、本人 git 历史与已有 PR #544/#566 贡献说明；保留带日期的历史规模数据，不冒充实时统计。
- Gaze：OwenCope/Gaze 仓库与本人已合并 PR #105/#106（2026-12-20 合并）；只写这两个修复，不写成自己作品。
- Codex Theme Creator：codex-skins/AGENTS 与 README，架构为 Electron 主题管理器、创作 Skill、平台运行时；修正旧 Swift 标签。
- 怪相馆 / MEME lab：WechatMemeLab/README 与 AGENTS 的照片/视频编辑、14 种预设、自由捏图、本地 GIF 导出；小程序入口与搜索名称由所有者本轮确认。
- 最后的书店：当前 README 的七天叙事、24 本书、四种结局、自由书库与书中剧场；删除旧“尚未跑通”概括。
- 电竞天赋检测站：README 的六维挑战、Canvas、雷达与本地最佳。
- LoveCourt：README、PRODUCT、部署记录与现有首页截图；公开入口 `https://lovecourt-pi.vercel.app/`，不发布私有仓库或有到期时间的本机隧道链接。分类遵循所有者指定，不臆造赛事名称或奖项。
- Codex Pet Collection：当前 README 与正式 pets 目录 17 个角色；Buddy、Zoro、SpongeBob 的第一格 idle 原图提取，192×208 V2 atlas 单元，透明裁边后压缩为 WebP，无角色重绘。
- 个人博客与 AI Job Notes：保留各自 NotionNext 内容流、学习/研究/复盘定位，产品介绍不再写本人写作与维护职责。
