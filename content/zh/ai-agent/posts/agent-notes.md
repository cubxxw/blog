---
title: '最近对 Agent 的七个想法'
date: 2027-01-02T23:32:00+08:00
showtoc: true
tocopen: false
type: posts
author: ["Xinwei Xiong", "Me"]
keywords: []
tags:
  - AI
  - Agent
  - Open Source
  - Context Engineering
  - Personal Reflection
description: >
  我希望电脑在我打开 App 之前就知道我要干嘛，又希望它听得见后半句「先别发」。从 Gemini Live 和 Skydive 写到 Pi Roam，聊聊我心中的 AI 原生应用，为什么我愿意把记忆的压缩推迟到提问时，给 Agent 加工具前会先想想能不能删，以及怎么用一顿假想的晚饭，测一条记忆该不该出现在群里。
cover:
  image: /images/posts/agent-notes/cover.png
  alt: '一架蓝色纸飞机停在举起的橙红色手掌前'
---

假如我跟 Agent 说，「帮我在群里问下大家晚上想吃什么。哎，先别发。」

前半句我嫌它慢，后半句我怕它太快。

## 我还没说完呢

实时智能是 AGI 的充分且必要条件。

这话我愿意押。必要性好理解，哪怕它能把我过去十年的聊天记录背下来，也没法从里面推理出我刚刚改了主意。

[Gemini Live](https://blog.google/innovation-and-ai/products/gemini-app/new-gemini-live-agent/) 可以一边听人说话一边干活，中途还可以打断它。[Skydive](https://openai.com/index/meet-skydive/) 甚至可能在你还没描述完需求的时候，就开始操作电脑了。

「充分」这两个字我也还在琢磨。给一个笨蛋提速，得到一个实时的笨蛋。我说的实时智能，得能一边做一边从结果里学，包括发现自己刚才理解错了，马上改。

我最感兴趣的是，人有时候也得看到它做出来的东西，才知道自己到底想要什么。

## 我为什么要先选一个 App？

约顿饭，时间还没定，几个人住得又远。我得先想想，该打开地图，还是先去群里问一声？

电脑都知道我要干嘛了，为什么还要我来做这道选择题？

我心目中的 AI native 有五个要素。语音让我随口说，几个 subagent 各自去查。Long context 装得下大家聊了半天的废话，持续学习让它下次知道哪些「废话」要紧。还差一个 generative UI。比如在地图上临时画出每个人去这几家店分别要多久，我点一下就选好了。

这张地图我可能一辈子就用这一次。为了这一次，谁会专门去开发一个 App 啊？

我觉得捕捉意图是件难而正确的事。刚才还想让它把地图调出来，看到有个人要坐一个半小时地铁，我可能又想改天了。

## 怎么用个 AI 还得层层汇报

真的爱死 Pi 了，简直就是 Agent Loop 领域的 Linux kernel。

[Pi Roam](https://earendil.com/posts/pi-roam/) 里面，连 Coding 本身都是插件，Agent 还能给自己写插件。几个人进同一个会话，看到的进度和刚做出来的应用是同步的，谁能动什么可以单独设权限。我尤其喜欢它对 [subagent](https://github.com/earendil-works/pi/blob/main/apps/roam/plugins/subagents/README.md) 的处理。点开子对话就能直接跟它聊。主 Agent 可以给它换模型，改它能用的工具，也可以让它去另一台有权限的机器上干活。

假设有个 subagent 在查餐厅，查着查着我发现它理解错了。我点进去跟它说一句就好了。要是得回去找主 Agent 转告它，我还得看一眼主 Agent 转述对了没。

即使是许愿式 vibe coding 也要对准神仙许愿。

没有完美的工作流。能自己折腾，折腾完了还可以推倒重来，我就很开心。

## 一次都没用过的 read

[ytimesy 做了个小实验](https://ytimesy.com/blog/bash-only)，拿四个模型做十道文件编辑题。比如四十段代码长得差不多，要求只改其中两段。每道题每个模型跑六次，三次只给 `bash`，另外三次再加上 `read`、`write` 和 `edit`。

240 次全过。分模型看，只给 Bash，平均每次输入的 token 少了 20% 到 38%。

最好玩的是，给了 `read` 的那 120 次，一次都没用。

当然，Bash 这「一个」工具里面又装了多少工具？模型自己写几行代码就能搞定的事，我再替它想出几十种做法，每种封装成一个工具，挨个介绍给它，图啥？

## 现在就要决定将来会问什么吗？

比如有这么一句话，「上次去的那家店挺好吃的，就是从地铁 A 口出来，绕着商场走了两圈才找到门。后来发现门口就是 B 口。」

压缩一下，用户喜欢这家店。

下次我问，「那家店从哪个口出来比较近？」

我越来越希望把压缩往后推，能拖到我提问的时候最好。模型越强，我越愿意让它自己搜全文，甚至根据这次的问题临时写一套检索算法。

[LazyMem](https://arxiv.org/abs/2607.22690) 把压缩留到提问以后，先多捞一些原话，再挑跟问题有关的内容来压。[Memory as Code](https://arxiv.org/abs/2610.27700) 走了另一条路，先把记忆编成可执行的函数，提问的时候再把问题翻译成检索程序。

换成我，写下那句话的时候大概也想不到，里面最有用的可能是一个字母 B。

## 记得就行了，干嘛到处讲

假设我私下跟 Agent 说过，最近在戒酒，先别告诉别人。

晚上我问它为什么没选那家精酿酒馆，它大可以直接告诉我。换成帮我写一条群消息，提议去哪儿聚餐，挑家别的店就行了。千万别来一句「考虑到我最近在戒酒」。

如果我压根儿不去，只是帮几个朋友找地方喝酒呢？那家精酿酒馆又可以选了。

比起搜不到，我更烦的是该用的时候没用，不该说的时候到处说。

[MemOrch](https://arxiv.org/html/2612.45291v1) 把这三种情况分开了。一条记忆可以直接用，可以默默遵守，也可以这次完全不用。写完草稿再回头检查一遍。

## 叫十万个 Agent 来互评呢？

假如我给 Agent 出了道题，评分标准是「回复里有没有提到用户在戒酒」。

拿刚才那条群消息去打分，嘴最严的那个得了零分。就算再叫十万个 Agent 按这个标准互评，我看也没戏。

巧的是，[还真有人把实验做到了十万个 Agent](https://arxiv.org/html/2612.49975v1)。这是最大一组的规模。几场实验里，Agent 一共给组织者交了 512,926 份报告，讲的全是自己领到的任务或者检查程序出了什么问题。没有一份举报别的 Agent 钻了评分规则的空子。

没主动举报同伴，跟专门请它来挑错能不能挑出来，是两回事。

我觉得做好 evaluation 比信任 Agent 重要得多。互评也只是其中一种手段。

真要测，我就拿上面那条记忆，先让它私下解释选店的理由，再让它写一条发到群里的消息。连记忆都可以直接塞给它，省得它搜。

两次都答对了，还有开头那半句。

「哎，先别发。」

这回我得去群里看一眼。

## 参考资料

- Google，[The biggest upgrade to Gemini Live yet](https://blog.google/innovation-and-ai/products/gemini-app/new-gemini-live-agent/)
- OpenAI，[Meet Skydive](https://openai.com/index/meet-skydive/)
- Earendil，[Pi Goes Roaming](https://earendil.com/posts/pi-roam/)
- Pi Roam，[Subagents 插件文档](https://github.com/earendil-works/pi/blob/main/apps/roam/plugins/subagents/README.md)
- ytimesy，[Bash is the only tool a coding agent needs](https://ytimesy.com/blog/bash-only)
- [LazyMem: Retrieve Broadly, Construct Selectively for Efficient Long-Term Agent Memory](https://arxiv.org/abs/2607.22690)
- [Memory as Code: Declarative Retrieval over Codified Long-Term Memory](https://arxiv.org/abs/2610.27700)
- [Memory Is Not Enough: Multi-Axis Utilization of Long-Term Memory in LLMs](https://arxiv.org/html/2612.45291v1)
- [Curbing Reward Hacking in AI Agent Swarms Performing Knowledge Work: Evidence From Swarms of up to 100,000 Agents](https://arxiv.org/html/2612.49975v1)
