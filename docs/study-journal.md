# Bear 书房与 Tormie 公开手记

首页原有书房的熊和红书签打开同一浮窗。桌面端可以左右换边，手机端从底部展开。空间的 /zh/projects/?profile=about 和 /projects/?profile=about 保留 Finder、照片背面、个人经历、阅读地图与完整履历。手记分别位于 /zh/projects/#thoughts 和 /projects/#thoughts。

## 作者端

网站没有读取私人工作区的授权。运行发布器的电脑需要现有 Tormie CLI 云端只读授权、作者确认的 `TORMIE_EXPECTED_EMAIL` 与 `TORMIE_EXPECTED_USER_ID` 和本机签名文件 `~/.config/cubxxw-blog/journal-author.pem`。签名文件仅属主可读写，Git 中只有 `netlify/functions/journal-author.json` 公钥。更换密钥时先更新公钥并验证部署。每轮同时核对云端地址、邮箱、账号 ID 和只读授权。不要把邮箱、私钥、CLI 凭据或原始导出放进构建环境。

- `npm run journal -- list` 查看当前公开版本。
- `npm run journal -- publish` 预览带 `cubxxw-public` 标签的候选原文，确认一条后发布。`replace PUBLIC_ID` 和 `withdraw PUBLIC_ID` 操作手工发布的条目。
- `npm run journal -- sync` 按精确标签同步一次。`watch` 在本机持续运行，每轮结束后等待 60 秒。删除笔记或移除标签后，下一次成功同步会撤下对应的自动条目。手工发布的条目单独管理。
- 已核对的旧手记可以保留原标签。作者端将 `TORMIE_JOURNAL_SELECTION` 设为仅文件属主可读写的本机 JSON 路径，按上海时间的记录日期分组，每组包含 `date`（YYYY-MM-DD）和 `ids`（由 `publicID` 对账号和原始记录生成的站内编号数组）。文件最外层为数组，最多五组。每组只查询当天最近三页，只同步编号匹配的完整原文。带公开标签的记录优先，两种来源会自动去重。移除已选编号并取消公开标签可撤下该条目。删除源记录、把记录移到另一天或记录超出查询范围也会撤下。文件缺失或查询失败时保留网站最近成功的版本。
- `sync --all` 或 `watch --all` 取消标签筛选，**会公开近期符合条件的全部原文，包括以前没有为网站挑选过的笔记**。即使 Tormie 暂时无法连接，也可用签名文件和 `npm run journal -- withdraw PUBLIC_ID` 撤下一条已同步的手记。该来源今后不会自动重新发布。若要恢复，可以手工重新发布。停止进程仅停止更新，保留最近成功发布的版本。
- 每轮最多检查按记录时间倒排的三页，每页最多 20 条。公开列表总共最多 50 条，手工条目优先。只接受 1 到 2,000 个 Unicode 码点的完整原文。过长、控制字符、附件、转录层、聊天和未通过身份核对的数据不会作为笔记发布。原文中的联系方式等敏感内容不会自动脱敏。
- 签名覆盖域名、时间、版本与写入内容。服务端使用 Netlify Blobs 强一致读取和条件写入，过期或冲突请求需要重新读取。同步后读回核对。身份查询暂时失败时等待重试，确认账号或授权不匹配时停止。公开字段限于正文、站内引用、发布时间和同步标记。页面仅在手记可见时每 30 秒更新一次，失败会清空旧显示并提供刷新。访客曾经复制的文字、已有聊天与外部副本无法随撤回清除。

## 问答

首页 Bear 与空间助手在服务端读取同一个公开列表，按手记编号与关键词挑选最多五条，作为参考文字交给原有 DeepSeek 模型。单条手记下的 Bear 按钮只预填问题。公开投影无法读取时，原有站内问答仍可使用。读者的本地笔记和 Tormie 私人会话不参与同步。

可选的 `问 Tormie Agent` 入口使用作者指定账号的独立 API 授权。在生产 Functions 的私密配置中设置 `TORMIE_PUBLIC_USER_ID` 与 `TORMIE_PUBLIC_CHAT_TOKEN`。仅授予 `messages:read`、`messages:write`、`agent:run` 三项，拒绝通用登录会话、其他账号和额外权限。该授权具备消息读写能力，必须仅在生产 Functions 内使用。不得将本机笔记读取凭据或常用聊天授权上传。到期前在 Tormie 更新授权并重新部署。未配置时隐藏该入口。

访客发送前可看到留存说明。每次提问使用全新话题，只把访客问题与服务端核对过的这条公开笔记交给 Tormie。提问与回答保存在作者指定的账号中，作者可查看。服务端仅返回当前话题对应的已完成回答，提问中途版本变化则丢弃回复。每 IP 每分钟 4 次，站点每天最多受理 100 次。超时不自动重发。删除这两个配置并重新部署即可关闭直连。

## 验证

`node --test scripts/public-journal.test.mjs scripts/bear-agent.test.mjs scripts/blog-ai-stream.test.mjs` 覆盖投影、版本冲突、作者身份、撤回和两种问答。`tests/e2e/study-journal.spec.ts` 在生成站点上用独立样本检查中英文、两种屏幕、书签焦点和问答。验收部署时先读 `/.netlify/functions/public-journal`。空列表只说明读取正常，正式同步需要另外核对写入与读回。
