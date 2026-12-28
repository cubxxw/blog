---
title: 'Claude Code and Codex Made Me Miss WeChat'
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
  Why do I keep checking on Claude Code and Codex? Building Pile In taught me to separate an agent waiting for my decision from one waiting for a receipt.
---

When I text a friend “Let me know when you’re done,” I get on with my day.

I don’t open WeChat every five minutes to see if they’re still typing.

I’m a lot less relaxed around Claude Code and Codex.

Say you’re heading out for dinner. You’ve asked Claude Code to run the tests and Codex to look into an intermittent crash on iOS. You’ve got your shoes on. Maybe one last look at the laptop.

Good thing you checked. One of those terminals has been sitting at a permission prompt for fifteen minutes.

**You’ve been waiting for it to finish. It’s been waiting for you.**

I want to put them both in a group chat and say, “Ping me if you need me.”

I’ve spent a fair bit of time figuring out what “need me” means.

## Three tasks finished. I rolled back two.

[Back in July](/growth/posts/2026-07-26-bottlenecks-after-ai/), I wrote about a morning when I woke up to three completed jobs. One agent had added Chinese, English and Japanese to a little tool. Another had implemented reading progress tracking on my blog. A third had converted an old command-line tool to a plugin architecture.

The tests passed. Ten minutes later, I’d rolled back two of the changes.

I’d specifically asked for all three.

If my phone had buzzed three times the night before to ask “Are you sure?”, I suspect I’d have tapped Yes three times and slept very well.

Here’s a question I wish I’d been asked about the blog.

> “Do you want to know how far your readers got, or do you want your readers to know how far they’ve got?”

One version might send data to my server. The other could be a thin line across the top of a page, drawn entirely in the browser.

Both fit the words “add reading progress.”

For that question, I’d take my shoes off and sit back down.

## Three requests. Why does the badge say two?

I like a detail in [Alma](https://alma.now/). When several coding agents are running, the ones waiting for an answer or permission rise to the top of the list on your phone.

If a friend and I were working on a website together, I could see us using [Mira](https://mira.pro/docs/team). In a shared workspace, my friend can ask to continue a session I started. Once I agree, we can both contribute, with a name and face next to each message.

I’m building [Pile In](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/getting-started.md), an open-source messenger. On a Mac, you can connect the Claude Code and Codex agents you already use. Each gets a conversation. You can also bring them into a group with friends.

{{< product image="/images/posts/pile-in/mac-chat.webp" alt="Pile In on Mac with conversations for Claude Code and Codex and a release checklist" caption="Try a fictional group chat without signing in. To use your own agents, connect them on your Mac." >}}

I thought a chat list and a place to collect requests would get me most of the way there. Then I had to decide what number to put in a little orange circle.

![Demo in Chinese. Two decisions are pending. The third row is a receipt check.](/images/posts/pile-in/approval-count.png)

[In this demo](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/media/pile-in-approval.webp), someone wants to use my agent to organize meeting notes. Someone else has invited me to a group. Both are waiting for me.

The middle item is different. I’ve already said yes. The app is still checking whether my decision got through.

Our badge used to count all three.

Imagine texting a colleague, “Yes, ship it,” just as your train enters a tunnel. A spinner appears next to your message. I want that spinner. What I don’t want is for the app to mark my colleague’s question unread again.

I’ve answered it.

Now the middle item stays visible, but [only the other two count](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/personal/approval-center.md). From the original chat, I can look up the decision I made. Whether it arrived and what happened next are separate questions.

## I said yes. Did it happen?

In December we ran a small test with a local Mac build. We gave Codex a public [web page](https://www.selenium.dev/selenium/web/web-form.html) and asked it to copy the heading into an open TextEdit document, then read it back.

We didn’t tell it the heading. It was two words. *Web form*.

[The first run](https://github.com/getyak/pile-in/pull/604) required two approvals. One to read the page, another to edit the document.

I’d just given you the URL and asked you to read it. Why are you asking if you can read it?

But before you touch a document on my Mac, please do stop. Which window? What are you about to replace?

[In the second run](https://github.com/getyak/pile-in/pull/605), with smart mode enabled, Codex read that public page directly. The write still required approval. Our test script checked the target window and the replacement text before approving. An independent read of the window returned *Web form*.

That’s all we verified. Whether the file had been saved to disk would take another check.

It sounds like a lot of work for two words. Now imagine the instruction was “Send the client the quote we just agreed on.”

I approve it. My connection drops.

The last thing I want to hear is “No problem, I’ll send it again.”

I’d much rather hear “You approved it. I can’t confirm it was sent.” At least I know to check my Sent folder.

I mute an awful lot of WeChat groups. Now I’ve gone and built my own messenger, and here I am trying to subtract one from a notification badge.

What I miss is the stretch of time after “Let me know when you’re done.” You go about your work. I go about mine.

If you use both tools, try [Pile In on your Mac](https://github.com/getyak/pile-in/releases) with something you were going to do today anyway. Send the message. Close the chat window. Leave the app running and the Mac awake.

I’m curious about the moment you come back.

**Your shoes are on. You turn around for one last look at the laptop. What are you checking for?**

## References

- [My July essay on bottlenecks after AI](/growth/posts/2026-07-26-bottlenecks-after-ai/)
- [Alma on mobile](https://alma.now/)
- [Mira shared sessions](https://mira.pro/docs/team)
- [Pile In setup guide](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/getting-started.md)
- [Approval counts and states](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/personal/approval-center.md)
- [Full approval inbox example](https://github.com/getyak/pile-in/blob/01fecf981a0f56a8a17ca9987360865f273df41f/docs/media/pile-in-approval.webp)
- [Selenium test page](https://www.selenium.dev/selenium/web/web-form.html)
- [First run with individual approvals](https://github.com/getyak/pile-in/pull/604)
- [Second run in smart mode](https://github.com/getyak/pile-in/pull/605)
- [Mac downloads](https://github.com/getyak/pile-in/releases)
