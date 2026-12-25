# 阿虚同学的储物间

> 面向中文搜索整理的互联网资源导航站：AI 工具、免费工具导航、电子书搜索、学习资料、效率软件、设计素材和常用网站。

线上地址：<https://axutongxue.com.cn/>  
GitHub：<https://github.com/tourisain/axutongxue>

[界面预览](#界面预览) · [功能特性](#功能特性) · [页面一览](#页面一览) · [图片与图标资源](#图片与图标资源) · [许可证与商用授权](#许可证与商用授权)

## 项目简介

阿虚同学的储物间（简称“储物间”）是一个纯静态中文资源导航站，收录约 3000 个可检索资源入口、380 个目录标签，并提供工具导航、场景化找资源指南和 12 个垂直主题页，覆盖 AI 工具、电子书搜索、学习资料、设计素材、在线观影/音乐/漫画、浏览器扩展、免费软件下载和视频下载等中文搜索需求。

本开源仓库包含站点公开前端代码与静态资源（HTML/CSS/JS、字体、图标、截图和导航数据）。**后端接口、统计后台、自动化运维脚本及密钥配置不在本仓库中**；本地直接打开页面时，网站留言、失效反馈、提交产品、数据统计等需要服务端的功能不可用。

## 界面预览

### 桌面端首页

![桌面端首页截图：顶部为搜索储物间、失效反馈、网站留言、提交产品四个功能按钮，右上角为设置与 GitHub 图标，下方是分类资源目录](screenshots/desktop-home.png)

### 移动端首页

![移动端首页截图：顶部图标带包含设置与 GitHub 入口，功能按钮横向滑动，下方为分类资源目录](screenshots/mobile-home.png)

### 设置面板

![设置面板截图：包含外观（深色模式、紧凑布局、高对比度）、阅读（字号缩放、链接打开方式）与恢复默认](screenshots/settings-panel.png)

### 提交产品

![提交产品弹窗截图：包含产品名称、产品网址、一句话简介、联系方式输入框，以及“已收录产品”页签](screenshots/product-submit.png)

## 功能特性

- **资源导航**：首页按 16 个一级分类、380 个目录标签整理约 3000 个资源入口，支持目录折叠并自动记住展开状态。
- **站内搜索**：顶部「搜索储物间」按标题与说明快速筛选资源，搜索页内高亮命中关键词。
- **失效反馈**：开启后点击失效资源即可上报，带分钟内次数限制与冷却。
- **网站留言**：支持公开留言与仅站长可见的私密留言（需配套后端接口）。
- **提交产品**：填写产品名称、网址、简介与联系方式提交审核，审核通过后展示在「已收录产品」中（需配套后端接口）。
- **外观与阅读设置**：深色模式、紧凑布局、高对比度、5 档整站字号缩放、链接打开方式（新标签页/当前页），支持一键恢复默认。
- **装饰动效**：点击粒子、鼠标丝带、闲置动效，打开设置面板时自动暂停；遵循 `prefers-reduced-motion`。
- **移动端适配**：390px/320px 窄屏无横向溢出；顶部按钮可横向滑动并带渐隐提示；弹窗与设置面板适配安全区和虚拟键盘（输入框 16px 防 iOS 自动放大）。
- **图标字体子集化**：仅内置站点用到的 26 个 Font Awesome 图标，字体约 7KB，按需加载且带缓存版本号。
- **SEO/GEO**：每页独立 title/description/keywords、canonical、Open Graph、Twitter Card、JSON-LD 结构化数据、`sitemap.xml`、`robots.txt` 与 `BingSiteAuth.xml`。
- **页面安全**：CSP、`X-Content-Type-Options`、`Referrer-Policy`、外链统一经 `go.html` 跳转并输出转义。

## 页面一览

| 页面 | 说明 |
| --- | --- |
| `index.html` | 首页，分类资源目录与场景化导航 |
| `tools.html` | 中文工具导航：AI 助手、AI 写作、图片处理、PDF 工具、效率软件、浏览器扩展、手机工具 |
| `scenes.html` | 资源搜索场景指南：按任务找电子书、学习资料、设计素材、常用软件和 AI 工具 |
| `updates.html` | 内容更新标准、资源收录与失效入口清理规则 |
| `reply.html` | 公众号自动回复资源入口汇总 |
| `go.html` | 外链跳转中间页（同源 referrer 自动跳转） |
| `404.html` | 404 错误页 |
| `ai-tools.html` | AI 工具大全：AI 写作、绘图、视频、PPT、助手与 API |
| `ai-writing-tools.html` | AI 写作工具推荐与免费额度、提示词技巧 |
| `browser-tools.html` | 浏览器扩展推荐：去广告、翻译、截图、保存、下载与脚本 |
| `ebook-search-guide.html` | 电子书搜索方法、网站、图书馆数字资源与格式选择 |
| `free-design-resources.html` | 免费设计素材：PPT 模板、图片、图标、字体与版权说明 |
| `free-software-downloads.html` | 电脑/手机常用软件安全下载渠道与防捆绑技巧 |
| `study-resources.html` | 学习资料网站：考研、编程、英语与公开课 |
| `bt-search-guide.html` | BT 磁力搜索原理、工具、技巧与版权安全提示 |
| `movie-tv-guide.html` | 在线观影追剧的合规渠道与影视/动漫/直播平台 |
| `music-listening.html` | 在线听歌、免费音乐与无损音乐平台推荐 |
| `online-comics.html` | 在线漫画与听书资源、漫画管理工具 |
| `video-download.html` | B 站/短视频/YouTube/网课视频下载的合规方法与工具 |

## 图片与图标资源

- `screenshots/desktop-home.png`、`screenshots/mobile-home.png`：桌面端与移动端首页预览，用于展示顶部功能按钮、右侧设置/GitHub 图标和分类目录布局。
- `screenshots/settings-panel.png`：设置面板预览，展示外观、阅读与恢复默认三块内容。
- `screenshots/product-submit.png`：提交产品弹窗预览，展示表单字段与已收录产品页签。
- `site-icon-a.jpg` / `site-icon-a.png`：站点头像与品牌图标母版（1254×1254），其中 JPG 用于 `sitemap.xml` 的图片条目；`site-icon-a.png` 是图标压缩源文件。
- `favicon.ico`、`favicon-48/96/192/512.png`、`apple-touch-icon.png`、`icons/icon-*.png`：站点 favicon 与 PWA 图标；`favicon-512.png` 同时作为 Open Graph / Twitter 分享图。
- `img/*.png`、`img/*.svg`：资源条目的平台支持与属性徽标（Windows、macOS、Linux、Android、iOS、网页、小程序、浏览器扩展、免费、付费等），页面中均带有对应的 `alt` 文本说明。
- `img/light.svg` / `img/dark.svg`：深色模式切换按钮的太阳/月亮图标；`img/bei.svg`：备案图标；`img/turu.jpg`：站点备用配图素材（430×430）。
- `fonts/fontawesome-webfont.{woff2,woff,ttf,eot}` 与 `css/font-awesome.min.css`：Font Awesome 4.7 图标字体子集（26 个图标，SIL OFL 1.1）。

## 目录结构

```
.
├── index.html                  # 首页
├── 404.html / go.html          # 404 页与外链跳转页
├── tools.html / scenes.html / updates.html / reply.html
├── ai-tools.html / ai-writing-tools.html / browser-tools.html
├── ebook-search-guide.html / free-design-resources.html
├── free-software-downloads.html / study-resources.html
├── bt-search-guide.html / movie-tv-guide.html
├── music-listening.html / online-comics.html / video-download.html
├── css/
│   ├── style.css               # 主样式
│   ├── responsive.css          # 响应式与移动端适配
│   ├── dark-mode.css           # 深色模式
│   ├── content.css             # 内容页样式
│   └── font-awesome.min.css    # 图标字体样式
├── js/
│   ├── jquery.js               # 主交互（目录折叠、深色模式等）
│   ├── resource-search.js      # 顶部「搜索储物间」
│   ├── find.js / search-enhancements.js
│   ├── feedback-report.js      # 失效反馈
│   ├── site-message.js         # 网站留言弹窗
│   ├── product-submit.js       # 提交产品 / 已收录产品
│   ├── site-notice.js          # 网站公告
│   ├── settings.js             # 设置面板
│   ├── sticker.js              # 小贴纸
│   ├── bookmark-export.js      # 书签导出
│   ├── sidebar-ad.js           # 侧栏广告位
│   ├── nav-manager.js          # 导航管理（配套后台）
│   ├── mouse-click.js / ribbons.js / idle-effects.js  # 装饰动效
│   └── recommendation-modal.js
├── fonts/                      # Font Awesome 4.7 子集字体
├── img/                        # 平台/属性徽标与配图
├── icons/                      # PWA 图标
├── screenshots/                # README 预览截图
├── manifest.json               # PWA 清单
├── nav-data.json               # 导航树数据
├── robots.txt / sitemap.xml / BingSiteAuth.xml
├── README.md
└── LICENSE
```

## 技术栈

- 前端：原生 HTML + CSS + JavaScript，无构建步骤、无框架依赖
- 图标：Font Awesome 4.7 子集字体
- 适配：桌面端与 768px/640px/420px 等响应式断点，支持深色模式、紧凑布局、高对比度与字号缩放
- 部署：任意静态站点服务器 / CDN / nginx；后端接口需单独部署（本仓库未包含）
- 浏览器：现代 Chrome / Edge / Firefox / Safari，支持 `prefers-reduced-motion`

## 本地预览

```bash
# Python
python -m http.server 8000

# Node.js
npx serve .
```

然后访问 <http://localhost:8000/>。由于后端接口不在本仓库，留言、失效反馈、提交产品、统计等接口请求会失败，其余页面与交互不受影响。

## 贡献与反馈

欢迎通过 Issue 或 Pull Request 反馈失效链接、推荐新资源或报告问题。

- 反馈邮箱：tourisain@163.com
- GitHub Issues：<https://github.com/tourisain/axutongxue/issues>

## 许可证与商用授权

Copyright (c) 2026 阿虚同学的储物间 (axutongxue.com.cn)

本项目采用 **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International（CC BY-NC-SA 4.0，署名—非商业性使用—相同方式共享 4.0 国际）**，完整条款见 [LICENSE](LICENSE)。

- **允许**：学习、研究、个人使用、修改、二次创作与非商业性分发；须署名原作者、注明是否修改，并以相同许可协议（CC BY-NC-SA 4.0）共享衍生作品。
- **禁止**：未经作者书面授权的任何商业用途，包括出售、付费服务、商业项目部署、广告/流量变现等。
- **商业授权**：如需商业使用，请先联系作者取得书面授权：**tourisain@163.com**。
- **许可协议链接**：<https://creativecommons.org/licenses/by-nc-sa/4.0/>

第三方资源说明：Font Awesome 图标字体遵循 SIL OFL 1.1（CSS 部分为 MIT）；站内收录的外部链接与第三方图片版权归各自站点所有。

## 相关

- 线上站点：<https://axutongxue.com.cn/>
- 公众号：阿虚同学
- 站点地图：<https://axutongxue.com.cn/sitemap.xml>
