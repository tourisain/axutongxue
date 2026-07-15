# 阿虚同学的储物间

> 面向中文搜索整理的互联网资源导航站：AI 工具、免费工具导航、电子书搜索、学习资料、效率软件、设计素材和常用网站。

线上地址：<https://axutongxue.com.cn/>

## 项目简介

阿虚同学的储物间（简称"储物间"）是一个纯静态中文资源导航站，收录约 2600 个可检索资源入口、400 多个目录标签和场景化找资源指南。本仓库包含站点全部前端代码、自建统计后端、SEO/GEO 自动化脚本和长尾关键词页面。

## 技术栈

- 前端：原生 HTML + CSS + JavaScript（无构建步骤）
- 统计后端：PHP 8.2（nginx 1.28），JSONL 事件流 + 每日汇总 JSON
- PWA：Service Worker 离线缓存
- SEO/GEO：PowerShell 自动化脚本（sitemap、llms.txt、IndexNow、品牌词校验）
- 部署：FTP 上传至服务器

## 目录结构

```
.
├── index.html              # 首页（约 2600 个资源入口）
├── tools.html              # 中文工具导航
├── scenes.html             # 资源搜索场景指南
├── updates.html            # 更新标准
├── reply.html              # 公众号自动回复资源
├── stats.html              # 统计仪表盘（密码保护）
├── ai-writing-tools.html   # 长尾页：AI 写作工具
├── ebook-search-guide.html # 长尾页：电子书搜索指南
├── free-design-resources.html # 长尾页：免费设计素材
├── study-resources.html    # 长尾页：学习资料网站
├── bt-search-guide.html    # 长尾页：BT 磁力搜索指南
├── css/                    # 样式文件
│   ├── style.css
│   ├── responsive.css
│   └── dark-mode.css
├── js/                     # 脚本文件
│   ├── jquery.js           # 主交互逻辑
│   ├── find.js             # 搜索功能
│   ├── site-metrics.js     # 自建后端统计上报
│   ├── sw.js               # Service Worker
│   ├── ribbons.js          # 丝带动画
│   └── mouse-click.js      # 点击特效
├── api/                    # 自建统计后端（PHP）
│   ├── collect.php         # 事件收集
│   ├── query.php           # 数据查询（密钥保护）
│   ├── ping.php            # 健康检查
│   └── config.php          # 配置（密钥、CORS 白名单）
├── scripts/                # 自动化脚本
│   ├── seo-geo-optimize.ps1  # SEO/GEO 每日优化
│   └── upload-stats-seo-pages.ps1
├── sitemap.xml             # 站点地图
├── robots.txt              # 爬虫规则
├── llms.txt                # AI 助手摘要
├── manifest.json           # PWA 清单
└── ai-site-summary.json    # AI 站点结构化摘要
```

## 核心特性

- **自建统计后端**：7 类事件上报（pageview、search、click_outbound、darkmode_toggle、performance、error、engagement），sendBeacon 优先、fetch 回退，IP 哈希速率限制
- **PWA 离线支持**：Service Worker 缓存核心页面，可添加到主屏幕
- **SEO/GEO 自动化**：每日自动更新 sitemap、llms.txt、ai-site-summary.json，提交 IndexNow，校验品牌词
- **长尾关键词页面**：5 个原创 SEO 页面，覆盖 AI 写作、电子书搜索、设计素材、学习资料、BT 搜索
- **暗黑模式**：系统偏好回退 + 0.25s 平滑过渡 + Secure cookie 365 天
- **移动端适配**：768px 响应式断点，touch 事件 passive 优化，低端设备动画降级
- **安全增强**：CSP、Referrer-Policy、X-Content-Type-Options meta 头

## 本地预览

本项目为纯静态站点，无需构建。直接用浏览器打开 `index.html` 或启动本地服务器：

```bash
# Python
python -m http.server 8000

# Node.js
npx serve .
```

统计后端需要 PHP 8.2+ 环境支持。

## 部署

1. 通过 FTP 上传修改的文件到服务器
2. 运行 `scripts/seo-geo-optimize.ps1` 进行 SEO/GEO 优化和 IndexNow 提交
3. 验证：访问 <https://axutongxue.com.cn/> 确认更新生效

## 贡献

欢迎通过 Issue 或 Pull Request 反馈失效链接、推荐新资源或报告问题。

- 反馈邮箱：tourisain@163.com / grllq458@gmail.com
- GitHub Issues：<https://github.com/tourisain/axutongxue/issues>

## 许可证

[MIT License](LICENSE)

## 相关

- 线上站点：<https://axutongxue.com.cn/>
- 公众号：阿虚同学
- 站点地图：<https://axutongxue.com.cn/sitemap.xml>
