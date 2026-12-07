# Figwright 搜索点击试点

最新续查（2026-12-08）：英文候选T14（11月21—12月4日）14日均返page行324曝光/1点击，8个literal查询配对合计201/0；页面点击在11月27日，不能归给返回词或称匿名点击，不计算201/324覆盖率。中文固定T14仍14计划日/8日返回12/1，延至12月4日的15日观察不改写T14。EN新单URL只读索引PASS、crawl仍11月21日；保存body/title未知，不重置候选起点，不宣称增长，GET463继续In Progress。下一T28末日ZH12月17日、EN12月18日。[当日日报](../daily-quality/2026-12-08.md)、[EN14原数](../daily-quality/evidence/2026-12-08/fig14-en-query-summary.json)

最新续查（2026-12-07）：中文候选T14（11月20—12月3日）14个计划日期的page/query请求均齐，但仅8日返回页面12曝光/1点击，其余6日unknown。唯一返回精确figwright查询1曝光0点击，不能把页面点击分给它或据低样本判增长。英文13日返回297/1，仍缺12月4日。新单URL只读索引PASS、crawl仍11月20日，Google保存body/title版本unknown；候选起点不变，GET463继续In Progress。[当日日报](../daily-quality/2026-12-07.md)、[缺行对账](../daily-quality/evidence/2026-12-07/fig14-gap-summary.json)

最新续查（2026-12-06）：T14日历已结束，final仅到12月2日，中文仍缺3日、英文缺3/4日，不能判效果。候选EN12日均返回261曝光/1点击；ZH13个计划日仅7日返回10/1，6日unknown。滚动28+28与候选期分开，Google保存body/title版本仍unknown，GET463继续In Progress。[当日日报](../daily-quality/2026-12-06.md)、[窗口原数](../daily-quality/evidence/2026-12-06/search-summary.json)

最新续查（2026-11-29）：完整本窗10月29日—11月25日，EN276曝光/1点击、ZH14/1；精确figwright EN185/0、ZH2/0，EN MCP17/0、plugin2/0。候选起点后EN5天返回144/0；ZH6个计划日仅3天返回、合计4/1，另3天unknown。这一次中文页面点击不分配给零点击查询，也不是完整效果窗口。T14/T28日期保持，GET-463继续In Progress；本轮未改试点或重复索引。[当日日报](../daily-quality/2026-11-29.md)、[窗口来源](../daily-quality/evidence/2026-11-29/window-status.json)

任务：[GET-463](https://linear.app/getyak/issue/GET-463/figwright-搜索点击试点明确入口补齐连接步骤并验证上线)。作者于2026-11-09明确授权完成该既有文章的搜索意图调查、修改、验证与上线。实施起点为 main `7f302b5366824860f45dfdf75831941e52665923`。

本轮页面实施状态：已上线并通过双语HTML核验，最终产品提交`5a0673739f6732696a661da65fabb06fca58aa70`。Google已接受两页[索引请求](evidence/figwright-2026-11-09/indexing-requests.json)，仍待确认新版实际抓取；搜索点击效果未验收。发布、失败与实际验证见[本轮日报](../daily-quality/2026-11-09-seo-clicks.md)。

## 基线与来源

Google Search Console，`sc-domain:cubxxw.com`，主站精确 hostname，Web / final，GSC 数据日期 America/Los_Angeles。使用仓库 `gsc-report.mjs`，显式 `--summary-response-aggregation byPage`；重叠快照按现有逐日选择规则去重。当前完整窗口2026-10-09—11-05；前一窗口2026-09-11—10-08。最新快照为11月8日采集的 `data/seo/gsc-2026-11-08.json`，数据截至11月5日。

| 语言 / 口径 | 曝光 | 点击 | 平均位置 |
| --- | ---: | ---: | ---: |
| 英文页面汇总，当前窗口 | 229 | 0 | 6.18 |
| 英文页面 × figwright，当前窗口 | 162 | 0 | 6.65 |
| 中文页面汇总，当前窗口 | 28 | 1 | 9.14 |
| 中文页面 × figwright，当前窗口 | 11 | 0 | 10.64 |
| 英文页面汇总，前一窗口 | 54 | 1 | 6.76 |
| 英文页面 × figwright，前一窗口 | 8 | 1 | 12.13 |

查询明细并非全部流量，不能把229与162的差值解释为未被覆盖的需求类型。前一窗口英文目标词只有8次曝光，不能据点击率作显著性判断。未返回的中文旧窗口行保持未知，不填零。

[基线原数](evidence/figwright-2026-11-09/gsc-baseline.json)保留窗口、完整性、页面行与返回的查询配对。11月9日上线前通过既有只读[Google索引检查](https://github.com/cubxxw/blog/actions/runs/42551163585)实际查询两页，均已收录、允许索引，Google与页面声明的canonical一致。英文最近抓取为9月26日10:30:38 UTC，中文为11月1日10:18:51 UTC；这是旧版的抓取记录，后续需要确认新版抓取。[检查原件](evidence/figwright-2026-11-09/inspection-before.json)

目标地址保持不变：

- [英文文章](https://cubxxw.com/engineering/posts/2026-09-26-figma-figwright-personal-design-system/)
- [中文文章](https://cubxxw.com/zh/engineering/posts/2026-09-26-figma-figwright-personal-design-system/)

## 搜索意图调查

2026-11-09使用公开网页搜索采样 `Figwright`、`Figwright MCP setup Figma`、`"figwright" setup codex`、`"figwright" free Figma` 和站点限定词。它不是固定国家、设备或登录状态的 Google 排名重现，不把返回顺序写成 Google 的实际排名。只有精确查询 `figwright` 在上述 GSC 配对中有已观察证据；扩展查询用于检查含义，不声称有额外搜索量。

品牌词采样首先给出[项目仓库](https://github.com/awdr74100/figwright)、[npm 包](https://www.npmjs.com/package/@figwright/mcp)和官方设置内容。项目维护者的[公开介绍](https://github.com/521xueweihan/HelloGitHub/issues/3478)说明同一用途：双向读写、MCP客户端加Figma插件、免费套餐可用。上游当前发布版本为[v0.7.0](https://github.com/awdr74100/figwright/releases/tag/v0.7.0)，固定提交`afd947f62ec1e2588d2e72bd5a6e768c05227148`。

| 意图判断 | 依据 | 原文缺口 | 本轮处理 |
| --- | --- | --- | --- |
| 找工具、知道它做什么，判断置信度较高 | 品牌查询配对；仓库和包说明直接回答用途 | 原标题以“一个人维护界面”起笔；定义在较深的Figwright章节 | 标题前置Figwright；正文首段说明第三方、双向、免费边界，并链接固定上游说明 |
| 连接工具、完成第一次读取，判断置信度中等 | 上游README有Setup与Connect；扩展查询出现安装内容 | 原文只有概括性的manifest导入说明，没有可用客户端配置及读取检查 | 增补版本固定的Claude Code JSON、Codex命令、插件导入和ping后只读检查 |
| 让工具服务长期设计维护，原文的主要命题 | 原文已有token、组件映射、卡片改版及平台边界 | 内容有价值，但先接触工具的读者需要先建立连接 | 保留原作者段落、主体章节、图表与旧版源码引用，再从连接入口进入维护练习 |

这些证据支持更明确的入口与安装路径，仍不能证明所有未点击曝光都由标题造成。本轮标题、摘要与前部答案一起变更，是一个入口与任务完成度的组合实验，不能把后续变化单独归因于标题。

## 变更边界

发布日期、URL、标签、封面、原有章节锚点和主体论述保持。增加真实 `lastmod`。新连接步骤固定v0.7.0；原token、组件与design_diff源码分析仍注明9月26日的`ee1ad57`，不将版本号升级等同于全文重新验证。

本轮没有新增实测成功的个人经历。连接步骤依据上游README，Codex命令格式按本机CLI帮助和[官方MCP说明](https://developers.openai.com/codex/mcp/)核对。文章验证与真实Figma插件操作属于不同证据范围，未实际执行的操作照实记录。

## 验证与效果观察

本轮的适用检查、上线SHA、可信部署和线上读回记在[本轮日报](../daily-quality/2026-11-09-seo-clicks.md)。该记录的发布状态以实际验收为准，不借已有页面200或历史CI成功证明本次上线。

后续每日任务先核对这两个URL的Google索引版本与最近抓取时间。确认采用新版之后，以首个完整GSC数据日开始观察28天；第14天只作中期记录。未确认抓取则保持待确认。英文和中文分别报告页面汇总及精确`figwright`配对；新增词另列，不倒填入基线。

英文Mem0页面作为未同步改写的背景参考，当前完整窗口406曝光/1点击/平均位置7.23，前一窗口781/4/7.31。它的主题与需求不同，只用于观察站点背景变化；一旦自身改动或抓取状态不匹配，标记受干扰，不作为因果对照，也不阻止更高价值的后续工作。

每次观测写清窗口、已知抓取状态、数据新鲜度和是否达到判读条件。样本仍不足时延长观察，不能把短期零点击或少量增长写成确定结果。Google标题与摘要是自动生成的，本次HTML更新不证明搜索结果已采用它们。[标题说明](https://developers.google.com/search/docs/appearance/title-link)、[摘要说明](https://developers.google.com/search/docs/appearance/snippet)

## 2026-11-10 续查

复用只读索引检查 [42689692761](https://github.com/cubxxw/blog/actions/runs/42689692761)，双语页仍 PASS、可索引且 canonical 匹配。英文最近抓取2026-09-26T10:30:38Z、中文2026-11-01T10:18:51Z，均早于实际部署2026-11-09T02:42:28.419Z。[检查与来源摘要](../daily-quality/evidence/2026-11-10/inspection-summary.json)保留源 SHA 和原件 hash。没有再次提交索引请求，未观察到新版抓取，首个可计入效果的完整GSC日、14天与28天判读日仍为未知。

新完整窗口10-10—11-06英文页面235曝光/0点击/CTR0%、精确 figwright 168/0/0%，中文页面30/1/3.33%、精确查询11/0/0%；前窗9-12—10-09英文页面57/1、精确查询9/1，中文旧行未返回保持未知。[新窗口原数](../daily-quality/evidence/2026-11-10/target-window-evidence.json)单列，未覆盖上文10-09—11-05冻结基线。新窗口也全部早于本次部署，不作为修改后的效果。补数前，设备与国家切片在该窗口无可计入日期，已由GET-478修复定时采集并补齐前后窗各28个计划日期；过滤切片的分母与无过滤页面不同，内部覆盖仍未知，不能替代原基线，详见[10日日报](../daily-quality/2026-11-10.md)。

## 2026-11-11 续查

只读[42893703167](https://github.com/cubxxw/blog/actions/runs/42893703167)两页均PASS、可抓取且canonical匹配；英文最近抓取仍2026-09-26T10:30:38Z、中文2026-11-01T10:18:51Z，均早于实际部署。[原始归属与回执](../daily-quality/evidence/2026-11-11/fig-crawl-readback.json)已核对。没有再次索引提交，效果首个完整日、T14、T28仍未知，GET-463保持In Progress。

新窗口10-11—11-07英文页面244曝光/0点击/CTR0%、精确figwright177/0/0%；中文页面30/1/3.33%、精确查询11/0/0%。前窗9-13—10-10英文页面59/1/1.69%，中文未返回保持未知。窗口完全在部署前，[新原数](../daily-quality/evidence/2026-11-11/search-target-evidence.json)与冻结基线分列，不作上线效果。[设备/国家分母对照](gsc-scope-2026-11-11.md)仅支持各上下文独立报告，不改变本实验主指标。

## 2026-11-13 续查

只读[43348000783](https://github.com/cubxxw/blog/actions/runs/43348000783)双页仍PASS、可抓取且canonical匹配，英文9月26日、中文11月1日的crawl仍早于11月9日02:42:28 UTC部署。没有再次索引提交，首个效果完整日、T14/T28仍未知，GET-463保持In Progress。[回执](../daily-quality/evidence/2026-11-13/inspection-summary.json)

新完整窗口10-13—11-09英文页面258曝光/0点击，精确figwright193/0；中文30/1、精确词11/0。前窗9-15—10-12英文68/1，中文未返回保持未知。本窗已包含洛杉矶11月8日部分部署日和11月9日，不能再称完全在上线前；仍因缺新版抓取证据而不能作为效果窗口。冻结原基线不覆盖。[原数](../daily-quality/evidence/2026-11-13/target-evidence.json)

背景参考Mem0保持未修改，本轮补查其真实查询、官方意图与Google索引状态，并仅保留入口假设。[调查](mem0-2026-11-13.md)不构成随机对照或文章授权，也不借其变化宣布Fig试点成立。

## 2026-11-14 观察

只读[43498816225](https://github.com/cubxxw/blog/actions/runs/43498816225)再次返回双页PASS、允许索引、自canonical一致；EN最近抓取仍9月26日10:30:38Z，ZH仍11月1日10:18:51Z，均早于9日发布。没有再提交索引请求，首个效果完整日/T14/T28未知，GET-463继续In Progress。[原件与来源](../daily-quality/evidence/2026-11-14/inspection-summary.json)

完整窗口10月14日—11月10日：EN页面259曝光/1点击/CTR0.39%，精确figwright199/0；ZH32/1/3.13%，精确词11/0。前窗9月16日—10月13日EN75/1，ZH未返回保持未知。当前窗含部署后的洛杉矶11月9—10日，但没有新版抓取证据，不能将这一点击记为修改收益或效果窗口。原冻结基线保持，[新原数](../daily-quality/evidence/2026-11-14/target-evidence.json)独立保存。

本轮主要接续已由作者批准发布的GoReleaser入口验收，不重复13日Mem0正文核查、两日维度控制或Fig标题调整。当前生产升级为62b，Fig内容本轮未改；后续以新版实际抓取和到期点击窗口为判读条件。

## 2026-11-18 观察

新只读[44302901347](https://github.com/cubxxw/blog/actions/runs/44302901347)已核6URL原件，Fig双页仍PASS/允许索引/自canonical，EN crawl仍9月26日、ZH仍11月1日，早于11月9日部署。没有索引重提，首个效果完整日/T14/T28未知。[结果](../daily-quality/evidence/2026-11-18/inspection-summary.json)

完整10月18日—11月14日页面窗口，EN253曝光/1点击/CTR0.40%，ZH32/1/3.13%；前窗9月20日—10月17日EN87/1，ZH未返回保持未知。窗口跨部署、缺新版crawl，不据1点击宣称试点有效，也不覆盖原冻结基线。[配对](../daily-quality/evidence/2026-11-18/search-evidence.json)

## 2026-11-22：已出现部署后抓取，效果数据尚未到期

只读[44944360194](https://github.com/cubxxw/blog/actions/runs/44944360194)在精确源码`ea840a57a48d1d9e732a4e16433e3385a6098ff9`的attempt1成功。6个目标逐项核对，Fig双页均PASS、允许抓取/索引、Google与页面canonical一致；没有重复提交索引请求。[原件归属](../daily-quality/evidence/2026-11-22/inspection-artifact-receipt.json)、[结果](../daily-quality/evidence/2026-11-22/inspection-summary.json)

| 语言 | Google最近抓取（UTC） | 首个完整GSC日期候选（洛杉矶） | T14数据窗 | T28数据窗 |
| --- | --- | --- | --- | --- |
| EN | 11月21日05:08:02Z | 11月21日 | 11月21日—12月4日 | 11月21日—12月18日 |
| ZH | 11月20日00:59:57Z | 11月20日 | 11月20日—12月3日 | 11月20日—12月17日 |

两次抓取均晚于11月9日02:42:28.419Z试点部署。原部署与当前生产`d2b572b9`的Fig双语Markdown blob相同，本轮没有再次改文章。[源码绑定](../daily-quality/evidence/2026-11-22/fig-content-source-binding.json)

上述日期仅依据部署后抓取记录推定观察起点。[Google官方接口](https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect)只返回索引版本状态，不做实时页面测试；`lastCrawlTime`是[最近抓取时间](https://developers.google.com/webmaster-tools/v1/urlInspection.index/UrlInspectionResult#IndexStatusInspectionResult)。接口不返回Google保存的正文，不能据此证明其已采用具体HTML字节、搜索标题或摘要。T14仅观察，T28待完整数据覆盖及对应对照窗口后判读，小样本不作因果结论。

最新既有快照只完整覆盖至11月18日，早于上述抓取。当前10月22日—11月18日EN页面225曝光/1点击，精确figwright165/0；ZH页面26/0，精确词9/0。前窗9月24日—10月21日EN121/1、ZH6/1。它们是背景窗口，不能作为此次抓取后的效果，也不覆盖原冻结基线。[完整窗口与配对](../daily-quality/evidence/2026-11-22/search-summary.json)。GET-463继续In Progress，等待数据到期，不提前Done或再重提索引。

## 2026-11-24：新数据仅触及中文观察起点

复用既有23日快照，完整28+28为9月26日—10月23日→10月24日—11月20日。EN页面158/1→191/1，当前精确figwright133/0；ZH页面16/1→16/0，精确词4/0。页面与查询配对分列，缺行unknown，不覆盖上文冻结基线。[新窗口原数](../daily-quality/evidence/2026-11-24/search-summary.json)

继续沿用22日已核的部署后crawl及候选观察日期，不重复索引或同一矩阵。最新完整请求只到20日，availability探针的21日不作完整页面/查询证据；因此只触及ZH候选起点一天，尚未覆盖EN候选首日，更没有T14/T28。GET-463继续In Progress，不据窗口总数或一个点击判断效果。[本轮验收与限制](../daily-quality/2026-11-24.md)

## 2026-11-27：仅覆盖候选观察起点的3/4个计划日期

复用既有26日快照，完整28+28窗口为9月29日—10月26日→10月27日—11月23日。EN页面173/1→244/1，ZH20/1→13/0；本窗精确`figwright`为EN166/0、ZH2/0。页面与查询各自保留请求上下文；这些滚动总数不是新版的完整效果窗，也不覆盖原冻结基线。[本轮原数](../daily-quality/evidence/2026-11-27/search-summary.json)

当前只覆盖EN候选首日11月21日起3个、ZH11月20日起4个完整计划日期，T14仍分别到12月4日/12月3日，T28到12月18日/12月17日。availability探针的24日不代替完整请求数据。沿用22日的抓取记录，不重复索引或同一矩阵；原试点、当前实际生产及本轮源码的双语文章blob一致，不当Google保存正文的字节证明。GET-463继续In Progress，等待到期数据，不从一个点击提前判定增长。[本轮调查与边界](../daily-quality/2026-11-27.md)

## 2026-11-28：核对MCP查询，窗口尚未到期

既有27日快照的完整本窗10月28日—11月24日，EN258曝光/1点击、ZH12/0；前窗9月30日—10月27日EN180/1、ZH22/1。EN精确figwright175/0、figwright mcp14/0、figwright plugin2/0，ZH精确词2/0。MCP查询的14曝光在22—24日；[具体调查](figwright-mcp-2026-11-28.md)核对已有固定版本步骤与真实双语HTML，没有新增确认缺口，未改文章或重复Fig索引。

候选起点后仅EN4个、ZH5个完整计划日期。EN4天均返回页面行、合计117/0；ZH只有2天返回页面行、返回行合计2/0，其余3天unknown，不填零。T14/T28截止日保持上表，不据早期观测判定效果。原5a、实际生产3a、本轮7076的文章blob相同，非Google保存字节证明；GET-463继续In Progress。[日期与来源](../daily-quality/evidence/2026-11-28/fig-window-status.json)

## 2026-12-02：待审续查，仍未完整T14

本条保留[12月2日读回](../daily-quality/2026-12-02.md)，后续文档审查与交付见[12月3日续交](../daily-quality/2026-12-03.md)。复用最新既有快照的完整本窗11月1—28日及前窗10月4—31日，EN页面191曝光/0点击→309/2，ZH25/1→15/1；这是滚动背景窗，不能把页面点击归给某条零点击查询，也不覆盖原冻结基线。

沿用原候选起点，EN11月21—28日8个计划日均返回，合计191/1；ZH11月20—28日9个计划日只有5天返回，返回行合计8/1，4天unknown。后者不是完整9日总计。T14截止仍是ZH12月3日/EN12月4日；必须等实际数据覆盖，日历到期不代表可判读。T28仍是12月17日/18日，Google保存正文与标题版本仍未知，不据早期单个点击判增长。[实际日期与来源](../daily-quality/evidence/2026-12-02/fig-window-status.json)

本轮6页真实HTTP含双语Fig，样本无问题；当前生产69252284与源码50336c72的双语Markdown输入一致，不是Google字节认证。没有重新提交索引或派发同一检查矩阵。GET-463原生读回In Progress、labels空，保持效果观察未完成。

## 2026-12-04 完整数据覆盖续查

[本轮日报](../daily-quality/2026-12-04.md)使用新完整滚动窗10月5—11月1日→11月2—29日，页面EN203/0→317/2、ZH26/1→14/1。这不是冻结原基线或Google采纳新版后的完整效果窗。候选EN11月21—29日9日均返回211/1；ZH11月20—29日10个计划日只有5日返回8/1，其余20/22/23/26/29日unknown。不要缺行置0或把小计称完整10日总数。

新加坡12月4日凌晨仍是LA12月3日中午，中文T14末日尚未结束，且实际final数据仅到11月29日；两语均未有完整T14覆盖。仍等ZH12月3日/EN12月4日截止数据，以及ZH12月17日/EN12月18日T28完整数据；Google保存body/title版本unknown，GET463保持In Progress，不重复索引。原数和112原始请求上下文归属见日报便携证据指向的外置正式原件。
