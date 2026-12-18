---
layout: post
title: "Four Model Dropdowns, Six Repositories - Steering Copilot Beyond the Prompt"
topic: tokenomics
description: "The prompts, specialist agents, skills and MCP tools behind Think Fast's model selectors, with the clarifications and failed attempts across a multi-session, multi-model build."
---

This post is about how I took the Think Fast UI from a fixed-choice application to allowing comparisons of a mix of models. I'm sharing how I went through that as the journey can be as interesting as the destination. And you get to see where I lost my mind in frustration and identified what I call the Bureaucrat Agent anti-pattern.

I asked GitHub Copilot to add four model selectors to Think Fast so I could choose the models running each side of an agent-workflow comparison. This is the build story, using my prompts and the resulting behavior to show what helped, what needed clarification, and where we both had to correct course. The visible change was four dropdowns. The work reached across six repositories, with the application tiers separated to give specialists a focused working context.

Think Fast compares generative-model and Microsoft Decision-1 routing in workflows for insurance processes and customer support. An orchestrator chooses the next worker, while the workers do the business-process work. The [series introduction](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html) explains the experiment. Here, we're looking at how the application was built.

This is also a concrete follow-up to [The New Management Problem](/tokenomics/2026/06/13/coding-agent-management.html) and [the coding-agent operating model](/tokenomics/2026/06/14/coding-agent-operating-model.html). We used multiple coding agents and models, reusable skills and MCP tools across several sessions. I supplied direction, checked the experience and pushed back when the work wandered.

The blocks marked **Prompt excerpt** preserve my wording. **Consolidated prompt** blocks combine a request with its actual clarifications, or shorten a long request, with spelling corrected. We didn't start with one perfect prompt. Dates below are Eastern Time.

## What I asked it to deliver

The original comparison had fixed model roles. I wanted to choose a Foundry project deployment (a configured model endpoint) separately for each lane's orchestrator and workers. A decision model could route work in either lane, while workers needed a generative model to produce their responses.

Here's the November 19 request, combined with the answers to Copilot's clarification questions.

**Consolidated prompt - feature and acceptance**

<!-- prompt:P01 -->
> /fleet Design the change, plan the critical path and parallel work, then build,
> test and deploy through the existing scripts.
>
> Let me choose the Foundry project deployment for each lane's orchestrator
> and workers. Orchestrators can use routing-capable generative or decision
> models; workers cannot use decision models. Apply this to all selectable
> workflows.
>
> The UI and backend traces must agree with the accepted choices. Remember
> selections for the next run without changing an accepted comparison. Move
> the detailed request information into collapsed Event Evidence.
>
> If Hosted Agents genuinely cannot support runtime assignment, use a
> simple four-name configuration and show the effective choices read-only.
> Don't add rules or guards unrelated to these requirements.

The strongest part of that request was following the selection into execution. A dropdown can look completely convincing while the backend continues calling its old default model. Acceptance needed to connect what I chose with what actually ran.

But my original wording said the orchestrator could use "any model." Copilot correctly asked whether that included deployments incapable of routing. I clarified that I meant routing-capable generative and decision models. It also asked whether the change applied to all workflows and how long choices should persist. Those were useful questions because the original prompt hadn't settled them.

The fallback needed investigation too. A fixed Hosted Agent package doesn't automatically prevent code inside it from selecting a model per invocation. Copilot's source investigation found a per-run client-construction path, so runtime selection remained the implementation direction. We didn't take the configuration-only fallback simply because the wiring wasn't there yet.

![Design showing four model choices feeding an accepted comparison and separate execution evidence for both lanes](/assets/2026/tokenomics/think-fast-copilot-model-selection-delivery/01-selection-to-evidence.svg)

*Follow each lane's choices into the accepted comparison, then into actual-call evidence. This is the design we were asking for; the retained execution results come later.*

## How that prompt became a team

I used GitHub Copilot CLI's standard `/fleet` mode to delegate the work to multiple agents. The repository instructions supplied our project requirements and specialist ownership boundaries; they didn't define Fleet mode itself. A coordinator gathered the agents' results and sent work to separate critics. Copilot subagents handled tasks such as architecture research and a "rubber-duck" design critique, while an MCP child-agent runner dispatched work into the owning repositories.

The repository split was a context-management choice. I wanted each specialist working from its tier's code and requirements slice, plus the shared contracts it needed. The web agent could concentrate on UI state and rendering without carrying the API's entire implementation through that change.

The coordinator's job was to keep the end-to-end objective and dependencies in view, passing focused assignments and collecting compact handoff records. The aim was to keep local working context relevant while preserving enough information to integrate the tiers. That creates coordination overhead too, so I wasn't assuming that adding agents would automatically mean fewer tokens.

The distinction between skills and MCP matters here. Copilot loaded the `design` skill before the feature design work, then `route-flow-debug` and `e2e-test` during the later repair. Those are reusable procedures that tell an agent how to approach a job. MCP (Model Context Protocol) exposes callable tools: the `repo-index` tool checked the workspace map, while `child-agent-runner` started repository-specific jobs.

This produced actual assignments. The first selector wave started jobs for the web, API, agent runtime and test-workflow repositories, mixing design work with frontend cleanup. It wasn't one agent claiming to wear four hats (a surprisingly expandable wardrobe).

Model choice applied to the coding team too. These are the development assistants, separate from the Foundry deployments selected inside Think Fast.

| Development work | Coding models observed in the session records |
|---|---|
| Coordination and scoped implementation/review | GPT-6.1 Sol and GPT-6.2 Sol |
| Foundry feasibility and pricing research | GPT-6.1 Terra |
| Rubber-duck design critiques | Claude Sonnet 5.5 |
| Bounded exploration and acceptance preflight | GPT-6 Luna |

Reasoning and context settings varied as well. Across the feature, repair and later restoration sessions, the records show `low`, `medium`, `high` and `max` reasoning settings, with both `long_context` and `default` context-tier labels. For example, on November 20 the coordinator changed from GPT-6.1 Sol at medium reasoning to GPT-6.2 Sol at high reasoning with long context. The November 23 repair later used GPT-6.2 Sol at max with long context.

I wasn't specifying every child's settings in every prompt. The audited native task calls omitted those overrides, and their resolved choices came from session inheritance or agent defaults. That matters if you want to reproduce the approach: naming a specialist doesn't tell you which model it ran. And changing a model, reasoning level or context setting alongside code and deployment changes doesn't establish which change produced the improvement. We didn't run a controlled comparison of the coding team.

## Why I was already pushing back on gates

There was some history behind the last line of that prompt. During the earlier workflow-selection work, I had asked Copilot for the graph from local code completion to Foundry. Too many stops were being described as blockers, when some were simply work the agent still needed to do.

My frustration also produced this, on November 11.

**Prompt excerpt - an overcorrection in my wording**

<!-- prompt:P02 -->
> Your  assertion that any proof is needed is false. The only proof is a deployed application that meets my requirements. Proceed

At this point, I was cursing "Bureaucrat Agents" and not just under my breath. But that was too broad. There were real packaging failures and a full VM disk among the problems. Saying that only the deployed outcome matters doesn't make the checks needed to reach it safely disappear.

A more useful correction came when a historical marker was disabling the application's Run button. I had required testing, and that had been turned into an application rule that prevented running it. I explicitly asked for the inferred marker to be removed. Copilot reported the warning gone and Run enabled after refresh, while correctly leaving fresh-run acceptance unfinished.

There were changes in my UI directions too. Initially I wanted the flowchart to show what actually executed, and tentatively blamed poor formatting on parallel calls. I explicitly allowed that diagnosis to be wrong. Later I requested a linear presentation within each lane even when execution was parallel.

Those are different things: a symptom, a possible cause and a display preference. If I bundle them together, Copilot has to work out which is the requirement. Making that distinction earlier would have helped.

## Repair the guard that no longer fits

The model-selection feature then encountered a release guard around a new generation directory. My response was more specific this time.

**Prompt excerpt - November 19**

<!-- prompt:P03 -->
> if "a new generation directory" was required by the feature set I required, then that should not have blocked deployment

Copilot's diagnosis reproduced a compatibility refusal before deployment: the new directory layout selected checks that didn't fit a legacy installed version. That called for a repair in the release logic. The directory's existence wasn't, by itself, evidence that the feature couldn't be deployed.

This distinction mattered because there were also legitimate controls protecting the existing deployment and its source. I wanted the owner to adapt the affected check while preserving its purpose. Treating a guard as untouchable would leave us stuck; removing it without understanding it could give us a different problem.

By November 20, deployment was still taking long enough that I changed the troubleshooting direction.

**Prompt excerpt - diagnose the whole delivery path**

<!-- prompt:P04 -->
> use diagnostics and systems thinking to get at the root cause of the very slow deployment.

That didn't instantly fix it. Copilot's progress reports show further release repairs and a long sequential broker rollout. The useful shift was asking which dependency was actually holding up delivery, which work was being repeated, and which independent steps could proceed alongside the active owner.

The process used specialists and independent critics, coordinated across the web, API, runtime, workflow/test and release work. Shared interfaces still had to be settled before dependent implementation could use them. Adding agents doesn't remove that dependency (there's limited benefit in parallelizing the waiting).

![Conceptual delivery flow with acceptance and shared design feeding parallel component work, followed by composed review and deployment feedback](/assets/2026/tokenomics/think-fast-copilot-model-selection-delivery/02-delivery-feedback.svg)

*This shows the intended organization, rather than a measured execution timeline. Notice where the work splits after shared design and where findings return to an owner. It doesn't establish how much time parallelism saved.*

## The first selected workers failed

The first live check we can trace exposed a real problem. The selected routers succeeded, but both selected GPT-5.4-nano workers failed. Later correlation found HTTP 400 responses, without enough provider detail to establish the exact cause.

At that point I pasted the failure message back with a very direct instruction.

**Prompt excerpt - November 20, including the reported error wording**

<!-- prompt:P05 -->
> Run closure lacks verified lane evidence or actual physical-call closure. Reconcile; do not repost.

The important part was preserving the attempted action. Another submission might create another run without explaining what happened to the first one. Copilot recovered that failed run and displayed it truthfully as an error. Recovery didn't turn it into a successful comparison.

Later, I ran another example and reported a different closure error. After Copilot proposed the remaining UI corrections, I expanded the testing permission in a clarification response.

**Prompt excerpt - a later, bounded authorization**

<!-- prompt:P06 -->
> Do these, then I authorize up to 5 runs; re-post if you assess that a re-post will let you proceed more quickly or accurately. Approved. GO!

That changed the earlier no-repost direction. It wasn't a permanent rule against further testing, and it wasn't permission to keep trying until the result looked attractive. There was a finite allowance tied to the work we were discussing.

As it turned out, this closing check didn't need those extra submissions.

## A successful run was hiding behind a broken screen

The new example had completed in the backend. Its accepted choices were Decision-1 orchestrators and GPT-4.1 workers in both lanes. The same-run check accounted for seven physical model calls in each lane and found both business workflows complete.

The browser was telling a different story. It was rejecting valid worker-completion events, so the sequence looked incomplete and worker timing disappeared. Fixing the stream decoder exposed another problem on recovery: the browser expected an error field on a successful snapshot.

Oops.

That second defect explains why testing the event stream alone wasn't sufficient. Reloading a saved comparison takes a different path through the client. Copilot repaired both paths, deployed the web correction and reused the same accepted run.

By the evening of November 20, the browser records showed four editable model selectors and both lanes reporting completion. The backend evidence and the screen finally agreed for that configuration.

That was useful acceptance. It didn't establish that the earlier nano-worker failure was repaired, since this successful example used GPT-4.1 workers. And the final live interaction with the expanded Event Evidence panel remained unchecked in that pass. The result was more specific than either "nothing works" or "everything is done."

<!-- CODE BLOCKER: A private implementation excerpt still requires export
approval. The authorized prompt examples demonstrate the steering, not the
selector-to-client implementation. Preserve that distinction before calling
this code-bearing case study review-ready. -->

<!-- SCREENSHOT 3: Matching model-selection controls and retained execution.
Status: blocked. No new comparison is authorized for this revision. Require
the approved exact origin, verified application state and capture permission;
do not substitute another workflow or fabricate a view. -->

## Choosing another model was another test

After that, I requested live token-price lookup as a separate enhancement. I asked the current session to research the official sources and write the opening prompt for a new session. We carried the requirements and workflow references forward explicitly, rather than expecting the new conversation to remember the previous one.

That next session used the MCP runner to start API and web source work with overlapping job lifetimes, followed by separate critic jobs. This is a concrete example of the parallelism I was asking for. It doesn't tell us how much faster delivery became.

Pricing also added its own acceptance questions, and it would be easy to blur them into the model-selection story.

For example, a model could be throttled while its price lookup was correct. I eventually made that distinction explicit.

**Prompt excerpt - November 21**

<!-- prompt:P07 -->
> pick different models. 429 failure for a particular model doesn't mean the pricing feature failed

Trying an authorized alternative made sense for investigating pricing and availability. It wouldn't establish that the originally failing model combination had been fixed. The question being tested determines whether changing models is helpful or avoids the problem.

On November 23 I reported another failing combination, this time involving Decision-1.1 and Decision-1 with GPT-5.6 Sol workers.

**Consolidated prompt - November 23 repair request**

<!-- prompt:P08 -->
```text
/fleet The Decision-1.1 orchestrator with GPT-5.6 Sol workers versus Decision-1
with GPT-5.6 Sol workers is failing. Resolve the execution problem and
remove the extra diagnostic text crowding the comparison view.
Work unattended.
```

There was a weakness in this report too. My prose named that pair, but the pasted accepted binding described a different current pair. The requested reproduction and the historical failed run needed to stay separate. A precise run identifier helps only when you attach it to the right question.

For this repair, Copilot dispatched separate execution and UI investigators. One followed the model-call path, while the other examined presentation and recovery state. They returned findings to the coordinator before the implementation and release work continued.

The execution investigation reproduced a reasoning-model continuation defect in the source. When a model uses tools, the next request may need protocol state from the previous response as well as the tool result. The repair preserved that continuation. The old run hadn't retained enough parser detail to prove that this explained its particular failure, so that causal claim remained open.

After the source and release work, the requested Decision-1.1/Sol versus Decision-1/Sol comparison completed on both sides. The run record has 31 successful physical calls matching the accepted model roles, with final business responses in both lanes.

There was one more twist. The observer initially rejected a difference in capitalization of a provider model-family name. Copilot corrected that comparison while keeping the selected-deployment and run-identity checks, then checked the same saved evidence again. It didn't need another model run to fix the checker.

Here's what those completed comparisons establish.

| Local date | Left orchestrator / workers | Right orchestrator / workers | Observed result |
|---|---|---|---|
| November 20 | Decision-1 / GPT-4.1 | Decision-1 / GPT-4.1 | Both completed; the same run was recovered in the corrected UI |
| November 22 | Decision-1 / GPT-4.1 | GPT-4.1 / GPT-4.1 | Both completed and passed same-run observation |
| November 23 | Decision-1.1 / GPT-5.6 Sol | Decision-1 / GPT-5.6 Sol | Both completed; actual calls matched the accepted assignments |

These are working selected configurations, not an exhaustive test of every deployment and workflow. They're also feature-acceptance observations, separate from the historical routing benchmark. There is no measured coding-agent productivity claim hiding in the dates.

## What I'd keep, and what I'd tighten

I'd keep the part of the original request that connected the user's choice to actual backend behavior. It gave us a way to distinguish a working control from a working feature. I'd also keep the conditional platform fallback, provided the agent investigates the real execution boundary before choosing it.

I'd tighten "any model" up front, separate a suspected cause from the behavior I want, and identify the failed run separately from the configuration I want reproduced. Those were places where my wording left useful work for clarification.

And I'd replace broad objections such as "any proof is needed is false" with a more precise challenge to a particular check. Some restrictions had been inferred beyond my requirements. Others protected something real and needed adaptation. Copilot had implementation work to do, and I still had to understand enough of the system to tell those situations apart.

This was a collaboration over several sessions. The useful prompts weren't all written at the start; some came from seeing exactly how the previous request had gone wrong.

## What's Next

For your next coding-agent feature, ask it to explain the first place where the user's requested behavior and the observed result disagree. Keep the original attempt available while it investigates. That gives the next prompt a concrete job, whether the problem is in the implementation, the deployment or the way success is being checked.

## References

- [Think Fast introduction: Maximize AI in Insurance Workflows](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html)
- [The New Management Problem](/tokenomics/2026/06/13/coding-agent-management.html)
- [The Operating Model: Rules, Agents, Critics, and Deployment](/tokenomics/2026/06/14/coding-agent-operating-model.html)
- [Think Fast evaluator discussion](/tokenomics/2026/11/19/think-fast-evaluator-methodology.html), for the separate question of what evaluator agreement establishes.
