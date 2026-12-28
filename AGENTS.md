# CLAUDE.md - Blog 开发助手提示文档

> **用途**: 为 AI 助手（Claude/Codex）提供博客开发规范和上下文
> **版本**: 1.0.0
> **创建**: 2026-03-28

---

## 🎯 核心指令

当用户请求博客相关任务时，请遵循以下规范：

- 主页默认保持作者已确认的布局，其他功能、质量或性能任务不得顺带重排；重新设计须先获作者明确同意，回归测试应保护原布局，不能靠同步改断言掩盖布局回归。

### 每日质量优化与上线（作者长期授权，2026-10-20）

- 每天新加坡时间 04:00 的质量任务必须完成：分析真实问题 → 给出每日优化选项 → 自主选择并实施 → 独立审查与验证 → 按现有发布链上线 → 线上读回验证。不得把只写报告或本地提交当作交付。
- 每个优化选项写明证据、影响、成本、风险、预期收益和验收指标，并标注本轮选中项及暂缓原因；日常范围清楚、可回滚的技术/性能/SEO 修复及其上线已获授权，无需逐日重复确认。
- 在隔离分支/worktree 实施，保护并行工作；按仓库已有规则交付到 main，不强制新建 PR。发布前通过适用门禁，发布后核对部署版本并验证关键路径；失败则诊断修复，不绕过门禁或将未知状态记为成功。
- 每轮更新 `docs/daily-quality/` 日报，保留优化前后证据、实际测试计数、提交、CI、部署和线上验收结果。已有未关闭问题继续按优先级推进；没有可验证、可行动的问题时不凑改动。确有阻塞时记录具体缺项，不能标记已上线。
- 此授权不包括自动发布新文章、批量改写作者观点、启用付费服务或扩大凭据用途。文章发布继续遵守作者确认要求；无人值守任务不使用 MiMo Token Plan。

### SEO 搜索增长优先级（作者明确要求，2026-11-09）

- 后续 SEO 任务以真实 Google 搜索点击为主线，先读 `docs/seo-growth-priorities.md` 与其中的实验登记。已有实验继续观察，再从真实 query×page 证据选择一个主要页面；核对搜索意图、完成必要修改与上线，并保留完整效果观察。
- 抓取、索引、正文阅读、采集或发布的实际阻断故障优先修复。其余站内搜索微调、视觉效果、依赖、CI 与局部性能维护进入次级维护队列，不能代替本轮搜索增长任务，也不能用测试通过或维护完成宣称获客改善。
- 自动候选为空只表示当前不满足自动修改条件。继续一项具体的缺证据调查，或记录真实阻塞；不得将“安全跳过”当成没有增长问题。保留现有自动修改门禁，不为产生候选放宽证据要求。
- 日报先报告选中页面的查询、曝光、点击、点击率和实际行动，再附必要维护。上线验收与 Google 重新抓取后的效果验收分别记录；查询缺行不视为零，样本不足不宣称增长或因果。
- 此优先级调整不扩大其他文章的发布授权，不授权批量改写作者观点或新付费服务。具体执行、候选顺序和当前授权范围见上述登记。

### 0. 项目级写作约束

- 博客选题默认由上游 `brain` 下发到 `_briefs/`；当前仓库只负责博客原生写作、公开研究、SEO/GEO、封面、验证与发布
- 执行 brief 前必须阅读 `_briefs/README.md` 与 `docs/blog-editorial-workflow.md`
- 从 brief 写文章、扫描并执行选题或完成整套发布前加工时，必须使用 `.claude/skills/write-blog-from-brief/SKILL.md`
- 新写或重写文章第一段、开篇 Hook、楔子或首屏时，必须使用 `.claude/skills/craft-article-opening/SKILL.md`
- 主写作流程只完成中文原稿；中文稳定后，英文翻译和中英文排版增强使用 `.claude/skills/translate-and-format-blog/SKILL.md`
- 使用 `npm run briefs:next` 选择待处理任务；每次最多认领一篇
- 旧 `writing-pipeline/` 已停用，不再承担母版或跨平台分发职责
- 自动化最多推进到 `ready-to-publish`，未经作者确认不得发布
- 本仓库的正式内容目录是 `content/{lang}/{section}/...`
- 聚合入口使用 `articles`，不是根级 `posts`
- 普通文章只放在：
  - `content/zh/ai-agent/posts/`、`content/zh/engineering/posts/`
  - `content/zh/growth/posts/`
  - `content/en/ai-agent/posts/`、`content/en/engineering/posts/`
  - `content/en/growth/posts/`
- 项目型文章只放在：
  - `content/zh/projects/`
  - `content/en/projects/`
- Products（`/projects/`）默认保持 **BEAR OS** 模式；Product Lab 只作为可切换的次级视图，必须支持从任一视图双向切换，不得替换 BEAR OS 默认入口
- 所有发布时间默认以中国上海时区为准，统一使用 `+08:00`
- 如果发布时间晚于当前上海时间，Hugo 生产构建会把它当作 future content，不会发布

### 1. 标签使用规范

**必须检查** `config/tags-mapping.json` 使用标准标签名：

```yaml
✅ 正确示例：
tags: [Go, Kubernetes, Deployment, AI, DevOps]

❌ 错误示例：
tags: [golang, k8s, 部署，人工智能，运维]  # 使用别名
tags: [blog - Annual Recap]  # 过长描述
tags: [en, first]  # 无意义标签
```

**标签映射规则**：
- `golang` → `Go`
- `k8s` → `Kubernetes`
- `博客` → `Blog`
- `人工智能 (AI)` → `AI`
- 参见 `config/tags-mapping.json` 完整映射

### 2. Front Matter 规范

```yaml
---
title: '文章标题'
date: 2026-03-28T12:00:00+08:00
showtoc: true
tocopen: false
type: posts
author: ["Xinwei Xiong", "Me"]
keywords: []
tags:
  - Go
  - Kubernetes
categories:
  - Development
description: >
  纯文本描述，不含 Markdown 语法
---
```

**注意事项**：
- `date` 必须显式写上海时区时间，推荐格式：`YYYY-MM-DDTHH:mm:ss+08:00`
- 不要混用 `+07:00`、UTC、或省略时区的本地时间
- `description` 必须是纯文本，不含 `**`, `*`, `#` 等 Markdown 符号
- `keywords` 建议默认保留为空数组 `[]`，只有在确实需要精细 SEO 补充时再填写
- 不使用 `draft` 字段；`content/` 中的文件一律视为可发布内容
- 未完成内容只能留在未合并分支；空占位页和内部 fixture 不得提交到 `content/`

**推荐的文章 meta baseline**：

```yaml
---
title: '文章标题'
date: 2026-03-28T12:00:00+08:00
showtoc: true
tocopen: false
type: posts
author: ["Xinwei Xiong", "Me"]
keywords: []
tags:
  - AI
  - Open Source
categories:
  - Development
description: >
  用 1 到 2 句话说明文章解决什么问题、适合谁读、核心结论是什么。保持纯文本，不写 Markdown，不堆砌标签词。
---
```

**为什么这是更好的写法**：
- 字段顺序稳定，便于批量维护和审查
- `date` 明确带 `+08:00`，不会因为时区导致“本地能看、线上不发布”
- `type: posts` 保持和现有文章模板一致
- `keywords: []` 比伪 SEO 关键词更安全，避免低质量重复
- `description` 只承担摘要职责，不承担宣传文案职责

#### 文章里的产品卡片

写到自己的产品时，先讲清读者遇到的问题。在正文第一次展示产品如何解决这个问题的地方，优先用博客的产品卡片。顺带提到某款产品时，文字链接就够了。

- **主产品**　在中英文文章的 front matter 中填同一个 ID，例如 `product: pile-in`。正文写 `{{< product >}}`。产品中心会按这个字段关联对应语言的文章。
- **其他产品**　需要展示第二款产品时，用 `{{< product id="tormie" >}}`，保留主产品字段。ID 查 [产品目录](data/products.yml)，例如 Leafhour 用 `leafhour`，Roamorrow 用 `solo-compass`。
- **日常维护**　名称、图标、发布阶段、双语简介、默认截图和链接统一在产品目录维护。复用现有短码，让组件按可用资料显示官网、演示和源码入口，不在文章中另写卡片 HTML 或样式。
- **特定版本或实验**　把可公开的真实截图放在 `static/images/` 下，用 `image="/images/..."` 指定图片，同时填写对应语言的 `alt`。用 `caption` 交代模拟数据、使用前提或验证范围。参考[嵌入示例](docs/product-integration-rubric.md#embedding-a-product-in-an-article)。

### 3. 文件路径规范

```yaml
content/
├── en/
│   ├── ai-agent/posts/        # AI Agent 文章
│   ├── engineering/posts/     # 工程文章
│   ├── growth/posts/          # 成长类文章
│   ├── projects/              # AI 项目文章
│   └── articles/_index.md     # 全部文章聚合页
├── zh/
│   ├── ai-agent/posts/
│   ├── engineering/posts/
│   ├── growth/posts/
│   ├── projects/
│   └── articles/_index.md
```

**不要再使用**：
- `content/en/posts/`
- `content/zh/posts/`

它们不再是内容主目录，只保留历史兼容语义。

### 4. 翻译文章处理

使用 `.claude/skills/translate-and-format-blog/SKILL.md`：

1. 中文文章稳定并经确认后再创建英文版
2. 在 `content/en/` 下保持与 `content/zh/` 相同的相对路径
3. 翻译可见文字，保留事实、引用、作者视角、资源路径和 canonical tags
4. 只在有助理解时为中英文加入仓库已支持的特殊渲染语法
5. 不使用 `draft`，不向 `content/` 提交未完成的英文占位文件

### 5. SEO 规范

**每篇文章必须**：
- 有独特的 `title`（含核心关键词）
- 有 150-160 字符的 `description`
- 有 5-8 个相关 `tags`
- `keywords` 默认可为空，不强制堆砌

---

## 🛠️ 常用任务指令

### 创建新文章

```bash
# 技术文章
hugo new content content/zh/ai-agent/posts/my-article.md
hugo new content content/en/ai-agent/posts/my-article.md

# 成长文章
hugo new content content/zh/growth/posts/my-article.md
hugo new content content/en/growth/posts/my-article.md

# AI 项目文章
hugo new content content/zh/projects/my-project.md --kind ai-project
hugo new content content/en/projects/my-project.md --kind ai-project
```

**更推荐的项目内命令**：

```bash
make new-post SECTION="ai-agent" POST_NAME="my-article"
make new-post SECTION="growth" POST_NAME="my-article"
make new-ai-project PROJECT_NAME="my-project"
```

### 添加文章的推荐流程

1. 先判断文章属于 `ai-agent`、`engineering`、`growth` 还是 `projects`
2. 用对应命令创建文件，不要手工新建到错误目录
3. 先补完整 front matter，再写正文
4. `date` 一律写上海时间 `+08:00`
5. 如果计划稍后发布，把工作保留在未合并分支；不要用 front matter 隐藏文章
6. 标准 Markdown 文章改完后只做文档级检查；全量构建与 E2E 交给 CI/CD

```bash
node scripts/check-ai-flavor.mjs <article...> --check
npm run frontmatter:check
npm run tags:check
git diff --check
```

`node scripts/check-ai-flavor.mjs <article...> --check` 只检查显式传入的文章并在 E 级错误时失败；检测器只分析中文内容。需要覆盖相对 `HEAD` 的 staged、unstaged 和 untracked 中文文章时使用 `npm run flavor:check`（即 `--changed --check`）。`npm run flavor:scan` 会扫描全部中文文章且不进入 check mode，不作为普通文章提交门。

### 检查标签

```bash
# 查看所有标签
./scripts/check-tags.sh

# 迁移旧标签到新标准
./scripts/migrate-tags.sh
```

### 构建测试

```bash
# 模板、样式、脚本或特殊渲染变更的本地开发
hugo server

# 涉及构建行为、模板、shortcode、路由或配置时的生产构建
hugo --minify
```

普通文章默认不启动浏览器、不截图、不跑本地全量 `npm test` 或 Hugo 生产构建。直接检查 Markdown、front matter、引用、内链和资源路径即可；全站构建、E2E 与视觉回归由 CI/CD 承担。只有 raw HTML、shortcode、新路由、特殊媒体或共享渲染实现发生变化时，才按风险补充定向检查。

---

## 📋 质量检查清单

在标记任务完成前，请验证：

### 文章发布检查

- [ ] Front matter 格式正确
- [ ] `date` 使用上海时区 `+08:00`
- [ ] 发布时间不是未来时间，除非明确要延迟发布
- [ ] 使用标准标签名（检查 tags-mapping.json）
- [ ] description 无 Markdown 语法
- [ ] 外部事实有相邻行内引用，文章最后有完整去重的 `参考资料` / `References`
- [ ] 有 cover image（可选但推荐）
- [ ] 双语文章翻译完整
- [ ] 含产品卡片时，核对发布阶段、截图、各入口及产品中心的文章链接。检查对应语言、手机窄屏、深浅色和键盘放大截图
- [ ] keywords 自动生成

### 模板修改检查

- [ ] 修改产品卡片或目录时，运行 `node --test scripts/article-product.test.mjs`，构建后运行 `npm run products:check`
- [ ] 修改后运行 `hugo server` 测试
- [ ] 检查移动端响应式
- [ ] 检查深色模式
- [ ] 验证 SEO meta 标签

### 标签治理检查

- [ ] 无重复同义词
- [ ] 无 count=1 的无效标签
- [ ] 所有标签符合命名规范
- [ ] 更新 TAGS.md 文档

---

## 🔧 配置文件说明

### 核心配置

| 文件 | 用途 |
|------|------|
| `config.yml` | Hugo 主配置 |
| `config/tags-mapping.json` | 标签同义词映射 |
| `TAGS.md` | 标签规范文档 |
| `CLAUDE.md` | 本文档 |

### 模板文件

| 文件 | 用途 |
|------|------|
| `layouts/_default/single.html` | 文章详情页（三栏布局入口） |
| `layouts/partials/article/marginalia.html` | 左侧 Marginalia 元数据栏 partial |
| `layouts/partials/article/editorial-tools.html` | 右侧 Editorial Tools 侧栏 partial |
| `themes/PaperMod/layouts/partials/header.html` | 头部导航 |
| `themes/PaperMod/layouts/partials/footer.html` | 页脚 |
| `themes/PaperMod/layouts/partials/post_meta.html` | 文章元信息 |
| `themes/PaperMod/layouts/_default/archives.html` | 归档页面 |

### CSS 文件

| 文件 | 用途 |
|------|------|
| `assets/css/extended/tokens.css` | 双主题 CSS tokens（明/暗模式变量） |
| `assets/css/extended/article-layout.css` | 文章三栏 12 格布局 |
| `assets/css/extended/article-typography.css` | 文章排版（标题、首字下沉、pull-quote） |
| `assets/css/extended/marginalia.css` | 左侧 Marginalia 元数据栏 |
| `assets/css/extended/editorial-tools.css` | 右侧 Editorial Tools 侧栏 |
| `assets/css/extended/article-bottom-sheet.css` | 移动端 Bottom Sheet |
| `assets/css/extended/nav-elegant.css` | 导航样式 |
| `assets/css/extended/custom.css` | 自定义样式 |
| `assets/css/extended/share-buttons.css` | 分享按钮样式 |
| `assets/css/extended/toc-highlight.css` | 目录高亮样式 |

---

## 🚨 常见问题

### Q0: 明明文件在 `content/` 里，线上却没有发布
**常见原因**: `date` 写成了未来时间，且使用了上海时区之外的偏移或错误时间
**修复**:
- 优先把 `date` 改成已经到达的 `+08:00` 时间
- 确认文章分支已经合并并完成部署
- 不要依赖“本地机器当前时区”和 Hugo 自己猜测

### Q1: 文章元信息显示 HTML 代码
**原因**: `post_meta.html` 未使用 `safeHTML` 过滤器
**修复**: 添加 `| safeHTML` 到 `delimit` 输出

### Q2: Description 显示 Markdown 符号
**原因**: Front matter 中直接使用了 `**`, `#` 等符号
**修复**: 使用 sed 移除或重写为纯文本

### Q3: 标签混乱重复
**原因**: 未遵循统一命名规范
**修复**: 运行 `./scripts/migrate-tags.sh` 批量替换

### Q4: 翻译文章内容为空
**原因**: 创建了占位文章但未翻译
**修复**: 补充完整翻译，或把占位文件移出 `content/`

---

## 📖 参考资源

- [Hugo 官方文档](https://gohugo.io/documentation/)
- [PaperMod 主题文档](https://github.com/adityatelange/hugo-PaperMod)
- [TAGS.md](./TAGS.md) - 标签规范
- [config/tags-mapping.json](./config/tags-mapping.json) - 标签映射

---

## 🤖 AI 助手行为准则

1. **代码优先**: 直接修改代码而非仅给建议
2. **证据基础**: 所有修改基于实际文件内容
3. **批量操作**: 使用脚本批量处理重复任务
4. **测试验证**: 修改后运行 hugo 验证
5. **文档更新**: 修改后更新相关文档

---

**最后更新**: 2026-03-28
**维护者**: Xinwei Xiong

## Imported Claude Cowork project instructions

我的个人博客，撰写文章的地方
