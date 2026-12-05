# CNI 网桥过滤查询：现文缺口与最小提案

状态：**完成证据调查与可审阅提案；未改文章、未发布。** 这是既有 Kubernetes 双语页的新查询调查，不扩大 Figwright 的文章许可。Sheets 的12月2日待答复另案保留，不重复催问。

## 页面、查询与口径

主要页面是[英文 CNI / CRI / CSI 文章](https://cubxxw.com/engineering/posts/deep-dive-into-the-components-of-kubernetes-cni-csi-cri/)，对应[中文页](https://cubxxw.com/zh/engineering/posts/deep-dive-into-the-components-of-kubernetes-cni-csi-cri/)。本次主查询为精确配对 `bridge-nf-call-iptables packet filtering mechanism kubernetes cni`，不是关键词工具估算的搜索量。

既有 GSC Web/final 快照，前窗 **2026-10-08—11-04**、本窗 **11-05—12-02**，各28个完整计划日期。date_page 为域级原请求后精确选取主站，query×page 是独立 hostname 过滤请求，实际响应 byPage；112个原始日上下文逐项核 SHA、分页、状态与目标行，并与既有报告一致。[便携摘要](../daily-quality/evidence/2026-12-06/cni-query-summary.json)

| 口径 | 前窗返回行指标 | 本窗返回行指标 |
| --- | --- | --- |
| 英文页面 | 209曝光 / 0点击，28日返回 | 339曝光 / 3点击，27日返回，11月7日缺行 |
| 精确查询×该页 | 未返回，unknown | 54曝光 / 0点击，9日返回，CTR 0% |
| 精确配对 GSC 平均位置 | unknown | 7.28 |

页面3次点击不能归给这个零点击查询；前窗查询缺行不能写成0，当前页面的返回行小计也不是全部内部数据完整证明。平均位置7.28不是实时 Google 第7名。54曝光样本小，**未证明缺步骤导致零点击**，也不承诺改文后点击增长。

## 已核事实与意图假设

两语源码的“Bridging Host Layer Networks / 打通主机层网络”小节各只有一段。它们已经说明 Linux bridge 流量在 iptables 路径下需要相应 sysctl，不能说原文没解释这个开关。当前没有 `br_netfilter` 模块、IPv4/IPv6差别、只读核查步骤或“sysctl键不存在”的诊断边界；既有标题和摘要仍定位 CNI、CRI、CSI 全景介绍。

本轮8页HTTP样本包含这两页：200、自canonical、语言互指、robots及全部重复 X-Robots-Tag、JSON-LD语法、同页片段均无问题。两份文章输入与实际生产 `69252284672834636399699d6bd399c45c961c8a` 相同。未发现新的抓取或阅读阻断，也没有 Google 保存正文版本的证据。

**假设**：这条包含具体 sysctl 名称和 packet filtering mechanism 的查询，部分读者需要理解桥接帧为何进入三层过滤链、何时需要该开关以及如何检查自己的节点。当前只有概念段落，直接排查的入口较弱。这是由查询与正文共同支持的意图假设，不是用户研究或固定地区SERP排名复现。

## 官方依据

[Linux Ethernet Bridging 的 Netfilter 说明](https://docs.kernel.org/networking/bridge.html#netfilter)区分桥接与路由路径：`br_netfilter` 让桥接包进入 IP/IPv6 netfilter hooks；仅当需要用相关 IP 规则过滤或 NAT 桥接流量时才需要该机制，不能据此把所有 CNI 都描述成依赖同一开关。

[Linux IP Sysctl 的 bridge 参数](https://docs.kernel.org/networking/ip-sysctl.html#proc-sys-net-bridge-variables)分别定义 IPv4 的 `bridge-nf-call-iptables` 与 IPv6 的 `bridge-nf-call-ip6tables`。节点实际内核、模块和发行版配置仍须现场核对，文档默认值不能代替读者机器的实测。

[Kubernetes Network Plugins](https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/)要求使用适配集群的CNI插件，并说明容器运行时加载CNI；1.24起已移除旧 kubelet 网络插件管理参数。提案只解释所讨论的 Linux bridge / IP过滤路径，其他插件的数据路径和要求需查对应版本官方说明，不给出“一键适用于所有集群”的设置。

三份官方页面已保存原HTML、抓取时间和 SHA 于外置正式证据，未复制长段原文，也未在本机或任何集群执行配置命令。

## 建议的最小修改

仅在两语现有网桥小节后补一个对应小节，保持标题、摘要、开篇、路由和其他 CNI / CRI / CSI 观点。建议标题为“桥接流量为何需要 bridge-nf-call-iptables，以及如何只读检查”及 “Why bridged traffic reaches iptables, and how to inspect it”。

拟加入的解释要点：

1. 用简短路径说明 `bridge → br_netfilter → IPv4/IPv6 hooks`；区分二层转发、IP转发与插件自己的数据路径，不把开关当作所有连通问题的解法。
2. 先识别节点内核、是否实际使用Linux bridge、当前插件及kube-proxy模式。给出 Linux 节点上的只读 `uname -r`、`ip -d link show type bridge`、模块与两个 sysctl 核查示例，并解释输出；不把 macOS 上没有同名键视为节点故障。
3. 说明模块未加载、内核未提供该功能或命名空间不同都需要继续确认；键不存在不能直接判定必须加载模块。配置修改、持久化与回退交由读者的具体发行版和插件文档，不默认执行 `sysctl -w`、重启或重装CNI。
4. 为两语小节提供直接锚点与相邻官方引用；若获准实施，再补真实 lastmod。保持已有复杂网络场景、IPv6与权限边界，不扩成整篇重写。

验收须先在隔离、明确版本的 Linux 环境逐条验证只读示例及无该键的分支；本轮没有该环境执行证据，因此不把方案写成已验证教程。文章实施另需作者许可、最新源码复核、比例适当的文档检查与发布后双语HTML/锚点验收。Google重新抓取、首个完整效果日及14/28天点击判读分别登记；部署成功不等于搜索效果成功。

## 选择与后续

本轮选中调查，成本低、可回滚，产物是具体范围和证据。直接改文章暂缓于许可及节点示例实证；未因没有自动修改候选而放宽门禁或用维护替代搜索主线。Figwright继续等待真正覆盖末尾日期的final数据；Sheets既有提案与许可问题保持原状。
