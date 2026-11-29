# Leon Website V1.0

Leon 的个人网站。首页、研究库、作品库和个人介绍分别位于 `/`、`/research/`、`/projects/` 和 `/about/`。本版本采用静态 HTML、CSS 和原生 JavaScript，本地字体及封面位于 `assets/`。

## 本地预览

从仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 `http://localhost:8000/`。正式导航使用站点根路径，本地预览也应从根目录提供 HTTP 服务。

## 内容维护

- **新增研究**　把报告和附件放在稳定的公开路径，封面放入 `assets/`。在 `content/research.js` 的数组中按展示顺序新增一项，填写 `title`、`category`、`description`、`links`。可选 `cover`、`alt`、发布日期 `date`（YYYY-MM-DD）及研究期间 `period`。每个附件使用 `{ label, url }`，需要下载时添加 `download: true`。相对路径从 `research/` 解析；复用已有附件时直接引用原文件。
- **新增项目**　把项目放入独立的 `experiments/<slug>/` 目录，或准备外部作品网址。在 `content/projects.js` 中添加作品的标题、分类、封面、替代文本、简介及访问入口。例如 `links: [{ label: "打开作品", url: "/experiments/<slug>/" }]`。相对封面路径从 `projects/` 解析。
- **更新 About**　编辑 `about/index.html` 的自述和主题区，以真实内容逐项替换「待补充」。确认需要同步首页简介时，再编辑根目录 `index.html` 的 About 板块。
- 两个库页共用 `catalog.js` 渲染清单。若要把新条目也列入禁用 JavaScript 时的简明入口，可同步更新对应库页的 `noscript`。预览完成后通过分支与 PR 审核。

## 原有资源与开发工具

保留根目录两条历史研究 PDF 路径、Excel 文件、实验原页及其样式。Pelican Test 的 Gemini 原始样本另需联网加载第三方依赖。`.agents/skills/ui-ux-pro-max/` 为仓库级 Codex Skill；默认 Pages 构建忽略该隐藏目录。设计原型、渲染截图和下载包保存在实验分支。

## V1.0 回退

本次发布分支基于 `ab0eb056db2b08b3ea129e3f2ef24f8ab9cd89fd`。在合并前可关闭发布 PR。合并后需要恢复旧站时，从最新 main 新建恢复分支：普通合并使用 `git revert -m 1 <本次合并提交>`，压缩合并或单提交变基使用 `git revert <本次发布提交>`。预览恢复结果，经新 PR 审核后合并。若后续已有其他改动，应复核冲突与资源路径，以保留无关更新。
