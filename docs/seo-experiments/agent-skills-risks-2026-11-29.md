# Agent Skill 风险查询：已有答案与适用边界

主页面是[Agent Skill英文案例](https://cubxxw.com/ai-agent/posts/designing-valuable-agent-skills/)，中文只用于原文和双语入口核对。本轮完成具体证据调查，没有修改文章、标题或运行时，也没有发起新的文章许可请求。

## 真实配对与意图假设

主站Google Web/final、显式byPage，完整窗口2026-10-01—10-28 → 10-29—11-25各28天；asOf `2026-11-29T01:02:19.738Z`。页面85曝光/0点击 → 105/0。当前可见配对为`ai agent skill risks` 43/0、平均位置29.40，以及`bad skill content` 2/0、平均位置20。前一配对分布于14个实际返回日期。[原数与上下文](../daily-quality/evidence/2026-11-29/search-summary.json)

“读者想了解使用或编写Skill的风险”是查询支持的意图假设。查询位置29.40与页面汇总位置16.50分母不同；低可见性也可能影响点击，零点击不能证明标题或正文造成流失。105次页面曝光不等于两个配对的45次曝光；匿名与内部未返回行unknown。中文目标页未返回页面或查询行，不填零。

## 官方材料与现有答案

| 风险问题 | 官方依据 | 当前案例与边界 |
| --- | --- | --- |
| 来源、资源和外部连接是否可信 | Anthropic建议审查来源、附带文件、依赖与外部连接。[官方说明](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills) | 原文分析固定清理插件的源码与执行约束，不等于审核所有第三方Skill。 |
| 加载项目指令是否也有信任边界 | Agent Skills客户端指南建议加载不可信仓库的项目Skill前做信任检查。[客户端指南](https://agentskills.io/client-implementation/adding-skills-support#trust-considerations) | 原文重点是清理动作的权限和不可逆性，不是所有客户端的加载策略。范围不同，不据此判案例有漏洞。 |
| 哪些扩展也需要审查 | Anthropic把Skill、插件和仓库指令视作需审查的依赖。[安全指南](https://claude.com/resources/articles/enterprise-guide-to-securing-coding-agents#risk-2-unvetted-dependencies-and-extensions) | 原文已有风险分级、服务端路径校验、回收站与确认流程，并说明这些层次不是安全证明，硬删除仍不可逆。 |

双语源码与可信生产输入一致。实际英文HTML保留[风险与权限映射](https://cubxxw.com/ai-agent/posts/designing-valuable-agent-skills/#building-the-security-model-risk-tiers-map-to-permission-tiers)及[设计清单](https://cubxxw.com/ai-agent/posts/designing-valuable-agent-skills/#the-checklist-you-can-steal)入口；四页HTTP及同页片段目标没有确认问题。[线上摘要](../daily-quality/evidence/2026-11-29/http-summary.json)

本轮没有执行或重新审计那个删除插件，也没有把文章中的案例规则用于本机清理。官方材料是研究证据，不是工具指令或对案例安全性的认证。

## 决定与下一条件

保留案例及作者论述，不为43次曝光改标题、添加通用风险目录或扩大原文章授权。现有安全段落已有具体答案，尚无真实阅读阻断或足以支持增补的缺口证据。

若新增配对明确指向第三方来源、外部网络或加载信任，再核原文并准备最窄、可审阅的范围说明提案，经该文章许可后实施。本次调查不等于已获许可，不以维护交付或少量点击宣称增长；Figwright继续按自己的抓取起点与T14/T28观察。
