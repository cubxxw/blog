---
title: '用了 Claude Code 和 Codex 之后，我开始想念微信'
date: 2026-12-28T14:27:37+08:00
showtoc: true
tocopen: false
type: posts
author: ["Xinwei Xiong", "Me"]
keywords: []
tags:
  - AI
  - Agent
  - Open Source
  - Productivity
  - Product Strategy
categories:
  - Development
product: pile-in
description: >
  我给朋友发完一句「弄好了跟我说一声」，就可以去忙别的了。可同时用 Claude Code 和 Codex 写代码，连出门吃饭都想折回来看看。做开源聊天软件 Pile In 时，我碰到了一个小问题。列表里明明有三件事没处理完，为什么角标只写着 2？从一次回滚和两次文档写入测试，聊聊什么事值得让 AI 停下来问我。
---

我给朋友发完一句「弄好了跟我说一声」，就可以去干别的了。

我不会每隔五分钟打开一次微信，看看对方还在不在「正在输入」。

换成 Claude Code 和 Codex，我就没这么洒脱了。

假设你准备出门吃饭，让 Claude Code 跑一遍测试，让 Codex 查查手机上偶尔闪退的问题。鞋都换好了，想起来，还是回去看一眼吧。

这一眼还真没白看。其中一个窗口停在十几分钟前，问你能不能执行下一步。

**你在等它干完。它在等你回话。**

我挺想把这几个家伙拉进一个群里，交代一句「有事叫我」。

不过，什么算有事？

## 三件事都做完了，我回滚了两件

[七月写文章的时候](/zh/growth/posts/2026-07-26-bottlenecks-after-ai/)，我记下过这么一件事。

前一天夜里，我让几个 AI 助手干活。一个给小工具加了中英日三种语言，一个给博客做了阅读进度统计，还有一个把旧的命令行工具改成了插件架构。

第二天起来，活儿全干完了，测试也过了。我看了十分钟，回滚了其中两个改动。

你说怪谁呢？三件事都是我自己明明白白叫它们做的。

假如当晚手机上弹出来三条消息，分别问我「确定要做吗」，我大概会连点三下确定，然后心满意足地去睡觉。

拿博客那件事来说。假如当晚它换个问法呢？

> 「你想知道读者读到了哪儿，还是想让读者知道自己读到了哪儿？」

我想看读者读到哪儿，可能要往服务器发数据。读者想知道这篇文章还剩多长，浏览器里画一条进度条就够了。

我随手记一句「给博客加个阅读进度」，两种做法都说得过去。

换成这个问题，我倒愿意把鞋脱了，回来坐一会儿。

## 待处理有三条，为什么角标写着 2？

几个编程助手同时在跑，怎么知道谁在等我？

我看了看现成的工具。[Alma](https://alma.now/) 有个细节我很喜欢，打开手机，等我回答问题或者批准操作的助手会排到前面。

如果我跟朋友合伙改网站，[Mira](https://mira.pro/docs/team) 还有个很适合我俩的功能。在同一个工作空间里，他可以申请接着我跟 AI 的那段对话往下做。我同意以后，两个人说的话各自带着名字和头像。

我自己做了一款[开源聊天软件](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/getting-started.zh-CN.md)，叫 Pile In。把 Mac 上已经在用的 Claude Code 和 Codex 接进来，它们各自在聊天列表里占一行。可以单独聊，也可以拉进群，跟朋友一起用。

{{< product image="/images/posts/pile-in/mac-chat.webp" alt="Pile In 的 Mac 会话列表和 Claude Code 整理的发布清单" caption="演示使用虚构对话，无需登录。使用本机助手需先在 Mac 上连接。" >}}

我原来觉得，给它们各开一个聊天窗口，再把消息收在一起，应该就差不多了。

后来碰到了一个很小的问题。

你看下面这张[演示截图](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/media/pile-in-approval.webp)。待处理列表里有三条，左边那个橙色的小圆点里，写的却是 2。

![Pile In 审批列表局部，模拟数据。三条记录里有两条等待决定，另一条正在核对回执。](/images/posts/pile-in/approval-count.png)

第一条，有人想借我的 AI 整理会议记录。第三条，有人邀我进群。这两件事都在等我点头。

夹在中间那一条，我已经点过同意了。系统还在核对上一次的操作有没有送到。

以前，这三条都算在我头上。

放到微信里想想。你问我「这个版本可以发了吗」，我回了「可以」。地铁进了隧道，那条消息旁边有个小圈，一直在转。

这个小圈我当然要看。可要是微信把你刚才问我的话又标成未读，我大概会有点恼火。

我回过了呀。

现在，核对中的那条还留着，随时可以翻。**[小圆点里只数还等我拿主意的事。](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/personal/approval-center.md)**

你从聊天里打开审批历史，能看到自己当时选了什么。至于那句话有没有送到，对方到底做了没有，还得看后面传回来的结果。

## 我说了「可以」，后来呢？

十二月，我在 Mac 上用 Pile In 的本地测试版做了个小实验。给 Codex 一个[公开网页](https://www.selenium.dev/selenium/web/web-form.html)的链接，让它把页面的大标题原样写进已经打开的一份测试文档，再读回来。

故意没告诉它标题是什么。那一页的标题只有两个英文单词，Web form。

第一次开着[逐次确认](https://github.com/getyak/pile-in/pull/604)，读网页问一次，往文档里写再问一次。

我把网址都发给你了，让你帮我看看，你又回来问我，能不能看？

可写文档之前，我还真希望它停一下。电脑上可能开着好几个文档。你准备把哪一份里的什么内容换掉？

换成[智能模式](https://github.com/getyak/pile-in/pull/605)再跑一遍，Codex 直接读了消息里给的那个公开页面。到写入这一步，才出现一次确认。

测试脚本核对了窗口和要写的内容，替我点了同意。最后又从窗口里单独读了一遍，确实是 Web form。

这次只验到窗口里的字变了。要说文件已经保存到硬盘上，还得另查。

为了两个单词，折腾这么久，好像挺无聊的。

假如把题目换成「把刚才商量好的报价发给客户」呢？

我点了同意，正好网络断了。那封邮件到底发出去没有？

这时候最怕它热心地跟我说「没关系，我再发一次」。

我宁愿它老老实实告诉我「你同意了，但我还没查到发送结果」。这句话看着挺扫兴，至少我知道，下一步先去查发件箱。

我平时没少嫌微信群吵，能免打扰的尽量免打扰。

结果自己做了个聊天软件，天天琢磨怎么给自己少算一个红点。

写到这儿我才想明白，我想念的是发完那句「弄好了跟我说一声」以后的那段时间。你忙你的，我忙我的。

如果你也同时用 Claude Code 和 Codex，[想试试 Pile In](https://github.com/getyak/pile-in/releases)，挑一件今天本来就打算做的事就好。Mac 上接好助手，发完消息，把聊天窗口关掉。应用留在后台，电脑保持唤醒。

要是过了一会儿，你又忍不住打开了窗口，我挺想知道那一刻发生了什么。

**鞋都换好了，又折回来看一眼。那一眼，你想确认什么？**

## 参考资料

- [七月的原文《AI 解决问题以后，问题会搬到哪里》](/zh/growth/posts/2026-07-26-bottlenecks-after-ai/)
- [Alma 手机端](https://alma.now/)
- [Mira 的多人协作](https://mira.pro/docs/team)
- [Pile In 中文上手指南](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/getting-started.zh-CN.md)
- [审批计数规则](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/personal/approval-center.md)
- [审批列表演示原图](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/media/pile-in-approval.webp)
- [测试用的公开网页](https://www.selenium.dev/selenium/web/web-form.html)
- [逐次确认测试](https://github.com/getyak/pile-in/pull/604)
- [智能模式测试](https://github.com/getyak/pile-in/pull/605)
- [Mac 版下载](https://github.com/getyak/pile-in/releases)
