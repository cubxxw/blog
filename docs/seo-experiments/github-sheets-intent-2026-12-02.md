# GitHub → Google Sheets：既有双语页的具体改文提案

状态：**待作者许可，未改文章、未发布。** 该页许可已于12月2日询问一次，尚无答复，不重复催问。提案文档的后续审查与交付见[12月3日续交记录](../daily-quality/2026-12-03.md)。该页不在 Figwright 的既定文章授权内，不能据日常技术维护授权直接改文。

## 选中的页面与真实查询

- [英文既有页](https://cubxxw.com/growth/posts/combining-github-and-google-workspace-for-project-management/)
- [中文既有页](https://cubxxw.com/zh/growth/posts/combining-github-and-google-workspace-for-project-management/)
- 源文件：`content/{en,zh}/growth/posts/combining-github-and-google-workspace-for-project-management.md`。

复用既有 GSC 快照，前窗 **2026-10-04—10-31**，本窗 **11-01—11-28**，各28个完整计划日期。Web/final、精确主站、实际响应 byPage；query×page 使用单独的 hostname 过滤请求。英文页面 **443曝光/3点击 → 365曝光/3点击**，CTR **0.68% → 0.82%**。

以下是同一英文页面返回的五条精确 query×page 配对，不是页面全部流量的分母：

| 精确查询 | 前窗曝光/点击 | 本窗曝光/点击 |
| --- | ---: | ---: |
| github google sheets integration | 67 / 0 | 56 / 0 |
| sync github with google sheets | 29 / 0 | 29 / 0 |
| connect github with google sheets | 30 / 0 | 26 / 0 |
| github to google sheets integrations | 24 / 0 | 26 / 0 |
| github to google sheets | 32 / 0 | 24 / 0 |
| 返回查询组合计 | **182 / 0** | **161 / 0** |

来源与逐日请求身份见[便携摘要](../daily-quality/evidence/2026-12-02/search-summary.json)及其中的正式原件引用。Google匿名/内部全部行覆盖未知；页面的3次点击不能分配给这五条零点击查询。平均位置和意图缺口可能影响点击，但没有证据证明缺步骤造成了零点击，也不承诺加一段教程就提高排名或点击。

## 已核的正文缺口

12月2日实际双语 HTML 为200、自canonical和语言互指正常，生产 source 为 `69252284672834636399699d6bd399c45c961c8a`。这两页 Markdown 与本轮源码 `50336c72db0e72b1a4144ad7263f5865e9dc72e8` 对应输入字节一致；这不证明 Google 保存的版本相同。

现有正文主要讲 GitHub Projects 与 Workspace 的协作分工，末尾推荐通过 API 或第三方工具把 Issue 同步到 Sheets。两语都有这个建议，不能说原文完全没提同步。但目前没有可复现的请求、字段映射、分页、重复执行或失败处理步骤，也没有代码围栏。英文 description 与第二条 TLDR、中文对应字段却明确提到双向同步。

本轮的意图假设是：上面五个查询中的部分读者想把仓库 Issue 变成可查看的表格，而不仅是了解协作原则。没有把其他产品介绍或作者的整篇观点列入改写范围。

## 建议批准的最小改动

在两语现有末尾的同步建议后，加一个对应小节；保留标题、路由、开篇、其他正文与原有协作观点。仅同步调整 description、第二条 TLDR 和真实 lastmod，使它们准确区分新增的单向示例与双向集成所需的额外设计。

建议小节标题：

- 中文：**把公开仓库的 Issue 导入 Google Sheets：单向、手动刷新**。
- 英文：**Import public GitHub issues into Google Sheets: one way, manual refresh**。

准备采用的中文说明：

> 如果非技术同事只需要看进度，可以先把 GitHub 作为事实来源，让表格只展示 Issue 的状态。下面的例子由读者在自己新建的表格里手动运行：读取一个公开仓库，刷新专用工作表，不回写 GitHub。它是一个可重复生成的状态快照，不是双向编辑器，也不会自动定时运行。

具体交付内容限定为：

1. 在新建的隔离表格中打开 Apps Script，选择一个公开仓库；示例不要求私有仓库令牌，不启用新付费集成。
2. 给出完整可复制的读取/映射函数。只向固定 GitHub API 地址 GET，明确 `state=all` 与分页；Issues 响应中的 PR 条目按 `pull_request` 字段排除。
3. 专用工作表只写 `Issue number`、`Title`、`State`、`Updated at`、`URL` 五列。原 Issue 编号/URL作为稳定身份；重复刷新重建这一快照，不累积重复行，不覆盖其他工作表。
4. 说明 Google 要求的授权、数据流向与用户自己的目标表格。未完成全部分页、返回错误或遇到行数边界时显示失败并保留上次成功快照，不能把不完整抓取标记为成功。
5. 对来自 Issue 标题等外部字符串保留文本语义，覆盖以 `=` 开头的公式输入风险；不把用户文字直接当作公式写入。
6. 用一张结果示意表说明如何核对一条 Issue 的状态和链接。可选自动化/私有仓库/双向回写只解释边界，不在本次实现：它们还需凭据、冲突处理和单独的范围确认。

拟调整的 description 文案：

- ZH：比较 GitHub Projects 与 Google Workspace 的协作分工，并用一个公开仓库示例，把 Issue 编号、标题、状态、更新时间和链接单向导入 Google Sheets；说明手动刷新、授权和双向回写的边界。
- EN：Compare GitHub Projects and Google Workspace, then import public GitHub issues into a dedicated Google Sheet with a repeatable, one-way manual refresh.

第二条 TLDR 将分别概括“GitHub 为事实来源、Sheets 为单向状态快照；双向编辑另需冲突与授权设计”，不继续把新增示例称为已实现的双向同步。

以上是拟交付内容，不是已经验证可运行的脚本。本轮没有创建或修改真实表格、调用私有仓库、安装触发器、执行脚本或发布文章。

## 官方依据与实现验收

[GitHub List repository issues](https://docs.github.com/en/rest/issues/issues#list-repository-issues)允许读取公开资源而不要求认证，提供 state 和分页参数；Issues 端点也可能返回带 `pull_request` 字段的 PR。因此示例必须明确是否包含 PR，而不是把响应全部叫作 Issue。

[Google UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)可发出 HTTP/HTTPS 请求，需要相应 external_request 授权。[Range.setValues](https://developers.google.com/apps-script/reference/spreadsheet/range)要求矩形数据与区域维度匹配，并把以 `=` 开头的值解释为公式。这些是实现边界，不等于本轮已取得任何账号的新权限。

作者许可后仍需完成：

- 对分页、Issue/PR筛选、空结果、重复刷新、失败保留旧快照与公式字符串做有意义回归；不使用放宽断言换通过。
- 核对完整中英文步骤、代码与摘要一致；依据仓库规则完成独立审查、最新head适用检查和既有发布链。
- 需要真实表格验收时只用隔离测试表格，先核账号归属与授权；没有权限或没有运行就保持未验证，不以静态检查冒充 Apps Script 现场执行。
- 预览与生产读回真实 HTML、代码示例、片段目标、canonical、双语互指和实际 deployed source；按影响运行适用原日检，不改变原门限。
- 部署时间与 Google 新版抓取分开登记；确认候选首个完整数据日后观察完整14/28天，按页面与上述固定查询组分别报告。缺行不补0，小样本不作因果结论。

## 成本、风险与回滚

预计为一小批双语示例工作；主要成本在真实 Apps Script 行为和失败路径验收。风险是把快照写成自动/双向同步、误写其他表格数据、丢失分页或把标题解释成公式。范围内明确排除私有仓库凭据、GitHub回写、新付费服务、定时触发器和整篇改写。

验收目标是读者能按原文得到一个可核对、可重复刷新的公开 Issue 状态快照；不是保证CTR提升。回滚只还原本次小节、description、第二条TLDR与lastmod，不改变原路径、主页或BEAR默认入口。
