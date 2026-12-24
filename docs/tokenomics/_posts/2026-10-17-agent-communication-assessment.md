---
layout: post
title:  "Continuous Learning with Agent Communication Skills"
topic: agents
description: Build on your strengths and use agent feedback to sharpen the way you communicate, learn, and work.
in_brief:
  - "Ask your agent to score how you communicate with it, with your strengths first. Building on what works is as useful as fixing what does not."
  - "My strongest habit was turning a good session into something reusable, such as a better skill or instruction."
  - "My weaker spots were setting priorities and saying when to stop. A short closing line in a request can fix that."
---

Getting ever better in communicating with agents is **the** skill. Tools are
changing even as we gain work experience with agents. Intentionally asking
your agents for ways to improve is one angle and that is a great way to learn
that I have posted about in the past.

Since we challenge **everything** in this new era, I'm also challenging the
premise that I need to work on the things where someone else says I need to
improve. While that's still important, it can take me off course from the skills
that I have developed through my life. Meaning, don't throw away the good things
that I have done in the past and learn a totally new system. Build on what I've done.

## Set it up with a prompt

I prompted GitHub Copilot which is the agent workspace I use through
GitHub Copilot CLI or Microsoft Scout to do many tasks in my day job. It is
similar in ways that I have prompted in the past asking for opportunities to
learn, but you'll see the different tack.

> Identify the attributes of human-agent communication. in light of our
> communication, analyze all my sessions with you in github copilot and scout
> and score me on those attributes. give me a table with scores, sorted with
> best at top. and below include a narrative about that output. I am doing this
> to encourage the continued use of skills I have developed that are effective

## Spend time reviewing the output

It'll use tokens, so make sure you're not doing this to check a box. Spend time
with the outcome. Because of the nature of it, if you have had any success
whatsoever in getting agents to do work for you, it should make you feel good
about the skills you've developed.

Give it a try and let me know how it goes by messaging me on LinkedIn. Here's mine.

## Hoopdad: Human-Agent Communication Assessment

Date: October 17, 2026

**Your strongest human-agent communication skill is turning one successful interaction into a reusable way of working.** You do not merely ask for an answer: you often improve the skill, instructions, test process, or handoff so future work benefits. That is the habit most worth deliberately continuing.

**Coverage and limits:** I inventoried **3,572 local Copilot and Scout session records containing 25,198 stored turns**, spanning late April-October 17, 2026, and checked hosted history reaching April 15. I scanned the stored user-message fields for filtering, then closely reviewed a **79-turn core sample across 60 sessions**, supplemented by targeted follow-ups and hosted examples. Automated prompts and material with unclear authorship were not credited as your personal writing. **This is a cross-session assessment, not a line-by-line audit of every transcript.**

Scores are judgment-based, not a standardized test: **9 = repeatedly demonstrated strength; 8 = strong but variable; 7 = effective, with recurring opportunities for greater precision.** I assessed meaning and usefulness, not spelling or typing polish.

### Your human-agent communication attributes

Sorted strongest first; equal scores are ties.

| Attribute and what it measures | Score | Evidence from your communication |
|---|---:|---|
| **Learning transfer:** turning experience into reusable capability | **9/10** | You explicitly ask to put lessons from difficult runs back into skills. Examples include improving `csdr-build` after challenges, creating `repo-index`, and turning narration feedback into `voice-reader`. |
| **Outcome framing:** describing the result that actually matters | **9/10** | Your October 17 deployment goal describes the user journey: clone the repository, run `azd up`, answer questions, and have the system running. That is substantially clearer than "finish deployment." |
| **Corrective feedback:** identifying the mismatch and redirecting the work | **9/10** | You distinguish approval from feasibility, question stale-session evidence, and ask why an agent used a checkpoint rather than the registry. Your corrections frequently identify the faulty decision, not just dissatisfaction. |
| **Evidence and verification:** requiring observable support for completion | **9/10** | You challenge "fixed" when findings remain visible. Your October 10 benchmark request specifies prompt counts, complexity levels, repetitions, timing, tokens, and CSV output. |
| **Audience and usability awareness:** explaining who must use the result | **9/10** | You require editable slide text, customer-appropriate content, simpler learner progression, and shorter executive wording. You describe quality in terms of the recipient's experience. |
| **Authority and scope boundaries:** distinguishing investigation, changes, and release | **8/10** | You often specify "local changes first," approval before pushing, read-only inspection, or no changes to underlying data. Some shorter approvals rely heavily on the preceding context. |
| **Output specification:** stating the form and destination of the deliverable | **8/10** | You name files, request exact commands and fully qualified paths, define slide sequences, and specify table or CSV fields. Broad phrases such as "polished" occasionally leave acceptance subjective. |
| **Context grounding:** supplying the facts the agent needs | **8/10** | You provide errors, commands, paths, environment distinctions, and prior-state observations. Requests referring to "the other session" or "that skill" sometimes require reconstruction. |
| **Openness to correction:** separating your hypothesis from established fact | **8/10** | You use language such as "Theory: this is related to collection," "correct me if wrong," and "I might have the process slightly incorrect." That gives the agent room to investigate rather than merely agree. |
| **Continuity and handoffs:** preserving progress across interruptions and sessions | **8/10** | You request resume instructions, identify concurrent work, and ask agents to check current status before continuing. Brief handoffs such as "other session committed and pushed; resume" can omit the exact revision or remaining objective. |
| **Prioritization and task decomposition:** making order and trade-offs explicit | **7/10** | You recognize parallel work and separate responsibilities. Larger prompts sometimes combine diagnosis, redesign, implementation, documentation, installation, and review without clearly ranking them. |
| **Unambiguous stopping conditions:** defining when the agent should finish or escalate | **7/10** | You sometimes give excellent bounds, such as three review iterations. Elsewhere, "until all agree" or "until completion" leaves the stopping rule open to interpretation. |

### What the scores mean

**You communicate as someone designing a working relationship with an agent, not just submitting isolated prompts.** The strongest recurring pattern is:

**Describe the intended result -> inspect what happened -> challenge a mismatch -> preserve the lesson.**

The last step is especially valuable. In Scout on August 7, you asked that challenges encountered during a presentation-building run become improvements to the underlying skill. In Copilot on September 14, you asked for a compact repository-navigation skill and an instruction that would carry across sessions. Those are concrete examples of making today's effort useful tomorrow. **Keep asking, "What should we change in the skill so the next run works better?"**

Your outcome framing is another strength to retain. The deployment example works because it makes success recognizable from the user's perspective. Similarly, "never output text as a graphic" explains a practical requirement, editability, that an agent might otherwise sacrifice for appearance. **You are particularly effective when you state both the desired behavior and why it matters.**

Your corrective questions also deserve reinforcement. Asking whether a blockage is **permission or feasibility** forces a useful distinction. Asking why an agent used the wrong source exposes a process defect. These are better interventions than simply asking it to "try harder." Importantly, **many of these corrections were responses to agent failures; their necessity is not evidence that you communicated poorly.**

The lower scores describe the cost of your speed, not a need to become more formal. You often communicate in compact, high-context messages while several workstreams are active. That is efficient when context is shared. It becomes less reliable when a new session must reconstruct ownership, priorities, or what "done" means.

The smallest useful adjustment is to add a short closing instruction to substantial requests:

> **First achieve X. Preserve Y. Stop when Z is verified. Ask me only if decision A is required.**

That would strengthen prioritization and stopping conditions without sacrificing your natural style.

**The behavior to preserve is your combination of practical outcomes, evidence-based challenge, and reusable learning.** Simplified Technical English could make the action boundaries clearer, but it should support those existing strengths, not replace your curiosity, judgment, or conversational speed.
