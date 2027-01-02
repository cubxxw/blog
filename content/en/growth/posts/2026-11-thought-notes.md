---
title: 'November 2026 Thought Notes'
ShowRssButtonInSectionTermList: true
date: 2026-11-30T23:59:59+08:00
showtoc: false
weight: 1
tocopen: false
type: posts
author: ["Xinwei Xiong", "Me"]
keywords: []
tags:
  - Blog
  - Monthly Notes
  - Personal Reflection
  - Personal Growth
  - Travel
  - AI
  - Agent
  - Product Strategy
description: >-
  November notes on building a booking system for a guesthouse, whether I’d make Agent Room again, testing AI agents and saving half a yuan on a sausage.
maturity: budding
---

It took the guesthouse owner ages to check me in.

I stood there watching him switch back and forth between booking platforms. When I wrote about it again on December 3, I jotted down two numbers. Six rooms. Seven platforms. He had one more platform than he had rooms.

That evening, I used an AI agent to build him a system for managing his bookings. Over the next few days he treated me to hot pot and home cooking. I did the math. The meals had cost him quite a bit more than I’d paid for the room.

On November 26, a friend brought up Agent Room. I’d more or less stopped maintaining it, and as far as he was concerned, the project had failed. If I could go back to the beginning, he asked, would I still do it?

Of course. If I had another shot at it, I’d give it everything I held back the first time.

Reading those two notes together, I had to laugh. If you’d asked me how much of a hassle it was for the owner to check someone in, I might have sounded more impatient than he did. Every time he switched platforms, I had to stand there a little longer.

With my own projects, I can spend ages working things out on my own. On November 7, I was still wondering whether the phone even needed a chat interface, how several agents should divide up the work, and who’d pick up the pieces if something went wrong. At 1:04 p.m. on the 26th, I wrote down my friend’s question. By 1:05, I was already wondering which window should close first when I hit Command + W.

Ninety-two seconds between those two notes.

I still think that keyboard shortcut is worth fussing over. The architecture can take its time. That first rush of enthusiasm wears off fast.

Back in [October](/growth/posts/2026-10-thought-notes/), I kept reminding myself to stop being so impatient for feedback. In November, I was kicking myself for waiting so long to put my work in people’s hands. Feedback like “How come nothing happens when I press Return?” I’d love to hear that on day one.

> Recorded 2026-11-05 — 2026-11-30
>
> I picked 22 notes from Tormie and flomo and grouped them by theme. Where a note appeared in both, I included it once. I kept the original timestamps and trimmed the text and voice transcripts.

## Quick Navigation

**22 notes · 3 themes** · [All months](/tags/monthly-notes/)

- [The hills and the cafés](#the-hills-and-the-cafés) · 8 notes
- [Where I got stuck building products](#where-i-got-stuck-building-products) · 11 notes
- [Keeping the spark and feeling free](#keeping-the-spark-and-feeling-free) · 3 notes

---

## The hills and the cafés

*8 notes*

<!--memo:1ded5ab224c7-->
### The factory building

> 2026-11-21 14:33:40

That factory building looks like it has quite a story to tell.

---

<!--memo:cbb291912c13-->
### Autumn

> 2026-11-21 20:52:24

I love autumn!

---

<!--memo:fd74b21737b1-->
### People who love sunsets

> 2026-11-22 14:37:43

I wrote down a wonderfully romantic word today, *opacarophile*. It makes me think of people who can’t get enough of watching the sun go down.

Part of what makes this moment so beautiful is how little time we have.

---

<!--memo:7b667042841c-->
### The café

> 2026-11-23 17:56:01

What a great space this café has.

---

<!--memo:db829d876ad7-->
### Dirty

> 2026-11-24 11:09:49

A plain, unassuming dirty coffee.

---

<!--memo:52a504979379-->
### The owner treated me to hot pot

> 2026-11-24 14:41:33

I picked a guesthouse near the hills in Xinyang. I love being up in the hills. Now and then I’d walk up to watch the sunset. There’s a temple nearby where people chant sutras every day. Some locals bring their own copies and follow along.

The first day was funny. I went to check in after dinner. The owner took his sweet time getting everything sorted out before he could finally check me in.

I used an agent to build him a little booking system that put room details and reservations from all the platforms in one place. Say someone books a room on one platform. You have to block that room on all the others. And there are the daily reports.

He was so pleased he treated me to hot pot and local dishes for several days running. It all added up to way more than the room cost me.

---

<!--memo:84acef6c26bf-->
### Sunset over Xianshan

> 2026-11-24 20:49:51

I haven’t seen the sky go that red at sunset in ages.

---

<!--memo:a47845ad6351-->
### My half-yuan theory

> 2026-11-29 16:55:33

There was a woman selling starch sausages outside a café.

I asked her how much. “Five yuan for two, ten for four.”

How much for one? Three yuan, she said.

I did some very careful arithmetic. If I bought just one, I’d be out half a yuan…

So I waited by the road for a bit. A kid came along, and we went halves on a pair.

My half-yuan theory, there you go.

---

## Where I got stuck building products

*11 notes*

<!--memo:c8f92fd48cc3-->
### Does the phone need a chat interface?

> 2026-11-07 20:43:55

I’m thinking about what Agent Studio should be. I’d like to get the Mac experience feeling really good before I start on iOS. If the phone is a remote control for approvals, does it really need chat?

Chat is where you interact. Approvals are how you stay in control. In between, something has to parcel out work to the agents. The interaction layer is the easiest. The controls determine whether the whole thing can work. Orchestration determines how far it can go. How do several agents keep their state in sync? How do you avoid loops and conflicts? Who takes over?

Start with one agent. Maybe you could even start without one, with just a connector and an approval policy. I need to know what’s actually happening on the other end. I said yes, but did the command run? Just getting the full approval request out of a third-party app, explaining it clearly, submitting a reliable response and checking the outcome would keep us plenty busy.

I’d like a regular Mac user with no development environment to get up and running in five minutes. Friends who use several agents could find a task and see what they’re being asked to approve without reopening a bunch of apps.

---

<!--memo:facefd70ba13-->
### Working together

> 2026-11-07 21:42:50

How do we keep issues in sync? How about documents?

---

<!--memo:839ed4e9a67d-->
### Managing a guesthouse

> 2026-11-23 13:02:49

When a room is listed on several booking platforms, can availability update automatically as soon as an order comes in?

I also went through everything a guest has to do from booking to checkout. Send arrival instructions and a door code once they’ve booked. Check their ID and collect a deposit on arrival. Refund the deposit when they leave, and let housekeeping know it’s time to clean.

---

<!--memo:d3a8c034261c-->
### Give every evaluation criterion a question that cuts the other way

> 2026-11-23 13:34:28

I can think of two ways to come up with a scoring rubric.

One is to decide what you want to measure, write test cases for each dimension, run a pilot, look at the failures, then revise the rubric and the tests together. Another is to let people look at the finished work first. Which do they like? Which don’t they like? Why? Write down their reasons and see if you can work a rubric out of them.

Especially with something new, where would you even get a right answer at the start? Your own judgment may be the first version of the standard. Come up with a hypothesis, run an experiment and take responsibility for the result.

The world changes every day. You can save a snapshot of one day’s material and run tests against it over and over to catch regressions. I’d also run real tasks every day specifically to find new problems to add to the tests.

The model doing the grading needs an evaluation too. Give it cases that people have already judged and check how often they agree. Otherwise a rising score might just mean you’re getting better at pleasing the judge.

And sometimes the answer comes out right by accident. Look at how it got there. A few unnecessary tool calls, a check it skipped. What if you asked it to do the same thing again?

I think every dimension needs a test that cuts the other way. If you’re testing how thoroughly it searches, check whether it stops when it should. If you’re testing initiative, check whether it pauses to ask when information is missing.

---

<!--memo:158e5030dfdb-->
### Halfway through typing a tag

> 2026-11-24 16:22:49

I’d like the tag I have in mind to come up naturally while I’m typing. Is there a good matching algorithm for that?

---

<!--memo:bae75be54d25-->
### Where did the photo go?

> 2026-11-24 16:23:43

I made a card in Tormie with a photo and some text. When I tapped Edit, the photo seemed to disappear from the editor. That’s really frustrating.

If the photo has location data, I’d like to see it on the card and have it show up when I share the card too.

---

<!--memo:16cec63baf9a-->
### If I could go back to the beginning

> 2026-11-26 13:04:14

A friend brought up Agent Room today. I hadn’t kept up with maintenance, and the project was still pretty rough around the edges. In his book, that made it a failure.

If I could go back to the beginning, he asked, would I still do it?

Yes. This time I’d give it more of my undivided attention.

Whether it was worth doing is one question. Did I give myself a real chance to go through the whole experience? That’s another. Looking back, what I regret most is how much I held back.

I can spend my day-to-day energy a little at a time. That first burst of excitement fades quickly. I can keep tinkering with the architecture for ages. Getting it into other people’s hands early gives me feedback, and that can keep the excitement going a little longer.

---

<!--memo:824875054787-->
### Pressing Command + W twice

> 2026-11-26 13:05:46

On the Mac, if the AI sidebar on the right still has focus, I want the first Command + W to close the sidebar.

Once I’m back on Tormie’s main screen, hit it again to close the window. The app keeps running in the background.

---

<!--memo:0e9d606d7d81-->
### Why doesn’t Return do anything?

> 2026-11-26 13:07:01

When I type a tag in Tormie, pressing Return does nothing.

I’m happy for tags to go anywhere in the text. But if it’s a tag, light it up so I can spot it. And when I search, I’d like to be able to pick from my recently used tags right away.

---

<!--memo:f61d70f21423-->
### A good build

> 2026-11-26 14:10:21

Design a good architecture and implement it well. That’s a good build.

---

<!--memo:aa0e1f811356-->
### The next day’s question

> 2026-11-27 22:40:53

How do you make a really good product?

---

## Keeping the spark and feeling free

*3 notes*

<!--memo:a7e590246d10-->
### Do you still believe in miracles?

> 2026-11-05 17:05:54

People say you can’t get that fire you had when you were young back once you’ve lost it. How do you tell if someone still has it? One way that occurred to me is to ask if they still believe in miracles.

When everyone around you is sighing and complaining, you start to sink with them. Stay there long enough and you can’t imagine any big surprises ahead. Little by little you lose interest.

Some people I know who have a religious faith seem to hold on to a bit of that fire. When they’re at odds with the world, they have a way of making sense of the conflict. Maybe that’s why they’re still open to miracles.

---

<!--memo:7a0172afbec2-->
### I’ve been wondering

> 2026-11-08 22:51:50

I’ve been wondering what I should become.

---

<!--memo:4f3af86cdc67-->
### The moon from the rooftop

> 2026-11-30 21:49:31

The lights were blazing tonight. A rare clear evening after the last few days. I could see stars when I looked up.

I thought of the sky full of stars when I was little, roughhousing with the other kids and looking up at the moon together on the roof. Time flies. I can’t even remember some of their names anymore. I do remember how scared I was walking home alone.

Then I thought of friends I’d met abroad and city lights I’d seen at night. I’ve had evenings this quiet in so many places.

Two or three years out of college, living in different places, watching people, going on long hikes. Different cultures and religions have nourished me all over again. Faith seems like a whole field of study in itself. Most of the time, we look for answers in little scraps of daily life. We hear a lyric, read a passage, or look to someone we admire.

I think it’s possible to make peace with yourself. Buddhism, Japanese aesthetics, reading the Stoics and Bertrand Russell have all given me different ideas. Everyone seems to need something to lean on. When the economy is growing, the belief that hard work can buy you a better life can keep a lot of people going.

I seem to have worked out my own way of making sense of the world fairly early. It’s been a real comfort. Even when things are hard, I have some way of understanding them and getting through them.

I like to think of the world in terms of finite and infinite games. I play a character who has to adjust to the rules of this round. Sometimes I can step back a little and see myself as the player. Living in different places makes this especially interesting. I can watch myself noticing things, feeling things, thinking.

So often I find this world beautiful. Sometimes it feels unfair. More often I feel how small we are and see how people struggle. I’ve spent a long time thinking about some questions and I still don’t have answers.

That feeling of something missing keeps coming back, again and again…

The next question, the one I may spend the rest of my life exploring, is what it means to be free inside.
