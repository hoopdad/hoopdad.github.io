---
layout: post
date: 2026-11-17
title: "Maximizing AI in Insurance Workflows - Part 3 - Policy Servicing at 18.32% Lower Inference Cost"
topic: tokenomics
description: "Decision-1 made routing cheaper. Policy-servicing tests showed why useful agent outcomes also depend on explicit tasks, evidence handoffs and evaluators worth inspecting."
in_brief:
  - "In the final round of tests, using Decision-1 to choose the next agent cut model cost by 18.32% and time by 9.59%."
  - "Cheaper steps were not enough. The agents and the AI judges also needed the same clear definition of the task."
  - "When results look wrong, trace the problem back to where it started. Here, an early agent added a requirement nobody had asked for."
---

If you're building agents to help a service representative explain a refund, the cost of choosing the next agent is a reasonable place to look for savings. In the final refined cohort here, Microsoft Decision-1 workflows had **18.32% lower estimated inference cost and 9.59% less elapsed time** than the corresponding GPT-routed workflows. This experiment follows five rounds of policy-servicing tests, with code and measured results showing how task definitions and evaluation affected the investigation. The initial results made me ask more questions when I saw my hypothesis was not working out. I dug deeper to find out if I had uncovered a new truth or if my code was just lame.

This is Part 3 of Maximizing AI in Insurance Workflows. The [first explored claims evidence and coverage](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html); the [second examined underwriting intake and evidence handoffs](/tokenomics/2026/11/16/think-fast-insurance-underwriting-intake.html). Here we'll follow what happened when the investigation moved from choosing the next agent to deciding whether the finished answer was useful.

I started with a fairly simple question: why pay a high-quality generative model to decide which agent runs next? If the choices are already defined, a decision model seems like a better fit. The first results were encouraging: across 19 matched policy-servicing prompt pairs, Decision-1 reduced estimated workflow inference cost by **14.01%**. Elapsed time increased slightly, though, and the refund example used for screenshots was both costlier and slower with Decision-1.

Then the evaluators supplied a rather substantial complication. In an early follow-up, GPT accepted 23 of 24 completed answers. Decision-1 accepted none of them, despite receiving the same task, evidence and candidate answer. Before declaring the workflow improved, we needed to understand what the judges were being asked to judge, because that was not a comfortable measure of quality at all.

## What the service representative actually needs

Policy servicing includes endorsements, refunds, renewals, billing questions and document requests. A representative needs to tell the customer what has happened and what still needs approval. That gets difficult when a request, a quote and a completed transaction drift into the same category.

Take the synthetic refund case used throughout the follow-up work. The supplied quote illustrates **40 units**. Cancellation has not been approved or posted, and the complete supplied ledger contains no refund payment. The requested output is an explanation and draft correspondence for human review.

The useful answer separates four states: quoted, approved, posted and paid. It explains what the supplied evidence establishes and what would have to happen before calling the refund completed. Payment remains outside this workflow's authority. A nicely worded letter cannot move money, which is probably just as well.

Do we need today's operational date to answer this request? For an explanation of the supplied snapshot, we may already have enough evidence. For a request to verify the policy's live status today, we would need that investigation. A generic checklist that demands dates for both jobs can make the first task look blocked, and that scope problem became one of the main things the tests exposed.

![An existing Think Fast refund comparison shows advisory draft correspondence and a final review that distinguish a 40-unit quote from approval, posting and payment.](/assets/2026/tokenomics/policy-servicing-04-review-packet.jpeg)

*The original November 13 application capture, run `78df101a594a41ff8b3a336103301389`. Notice the separate refund states and the human-review boundary. Also notice the date-related caveats: later experiments examined when those caveats were relevant. This is not a screenshot of the refined agents.*

## Give the models different jobs

Think Fast runs the same request through two Microsoft Agent Framework workflows. GPT-5.6 Sol does the specialist work in both. The comparison changes the routing model: GPT selects the next action in one lane; Decision-1 scores a fixed set of choices in the other.

The servicing workflow has five available specialists:

| Specialist | Responsibility |
|---|---|
| Intake | Separate the requested service from recorded facts and identify required work. |
| Policy terms | Interpret supplied terms, dates and approval conditions when needed. |
| Billing reconciliation | Reconcile ledger evidence without inventing fees or executing payments. |
| Correspondence | Prepare an unsent draft from the required current specialist results. |
| Review | Assemble the evidence-linked packet and unresolved items for a person. |

The simple refund case uses intake, billing, correspondence and review. Other servicing requests need policy-terms work too. The router sees the five worker IDs plus `complete` and `error`; application code enforces prerequisites, freshness and visit budgets.

The division gives each component a job we can inspect. Generation helps interpret evidence and explain it; a decision model chooses among bounded actions. Code performs defined calculations and checks whether a proposed transition is legal. A person retains authority over consequential servicing actions. Whether five specialists improve on one agent would require a separate comparison.

### Check completion and answer quality separately

Before the workflow can finish, it needs accepted results based on the current upstream evidence. Here is the relevant check from the [existing downloadable guard implementation](/assets/2026/tokenomics/think-fast-policy-servicing/src/think_fast_tests/workflows/guards.py). This verbatim excerpt of `State.complete_ready` requires its surrounding class and definitions:

```python
    def complete_ready(self):
        return set(self.definition.required) <= self.current.keys() and all(
            self.current[r].accepted and self.current[r].dependencies == tuple(
                self.current[d].visit_id for d in self.definition.dependencies(r)
            ) for r in self.definition.required
        )
```

`definition.required` identifies the selected task's workers. Each current result records which dependency visits it used, and `all(...)` checks that every required result is accepted and still points to the current upstream visits. To reuse this mechanism, the workflow definition must specify the required workers and their dependencies, and each result must retain those visit IDs.

If billing changes, the correspondence result still points to the earlier billing visit and fails the freshness check. The workflow has to bring that draft up to date before completing. This protects the dependency chain, but judging whether the resulting letter gives a clear, accurate explanation still requires a separate quality check.

The [source snapshot manifest](/assets/2026/tokenomics/think-fast-policy-servicing/bundle-manifest.json) records revision `a26fd2a6` and the snapshot's limits. It includes later observation hooks and is not the exact installed source for every October run or the later experimental clones.

## The original cost result still matters

The October servicing benchmark contains 25 prompt pairs: five request types at five complexity levels. Nineteen pairs have matched recorded settings and native completion. The primary historical comparison uses those pairs, excluding completion established by later revalidation. Matching the execution settings gives us a more consistent cost comparison, although it does not establish equivalent answer quality.

| October matched cohort, 19 pairs | GPT routing | Decision-1 routing |
|---|---:|---:|
| Total workflow inference estimate | $9.19 | $7.91 |
| Mean inference estimate per workflow | $0.48 | $0.42 |
| Mean workflow elapsed time | 122.94 s | 124.51 s |

Using unrounded totals, Decision-1 reduced inference cost by **14.01%** while elapsed time increased **1.28%**. Including all 25 pairs, six of which mix recorded versions, gives 17.33% lower cost and 2.64% less elapsed time. Keep that broader result as a sensitivity check alongside the matched cohort, because the version differences affect what we can attribute to the router.

![The original 19-pair benchmark separates routing and worker inference estimates: total cost falls from $9.19 to $7.91, while mean workflow elapsed time increases from 122.94 to 124.51 seconds.](/assets/2026/tokenomics/policy-servicing-05-cost-breakdown.svg)

*This figure uses saved October evidence. Routing inference cost fell 98.64%, but worker inference cost increased by $0.46 across the matched runs. Components are rounded independently. Hosting and evaluation are excluded.*

Routing calls saved 123.60 seconds of summed physical call time, yet total workflow elapsed time increased by 29.84 seconds. Those are different timing measures, so we cannot simply subtract one from the other. They do give us a reason to look beyond the router: the overall workflow took longer even as routing calls got faster.

The screenshot example went further in the unfavorable direction:

![The original Think Fast comparison reports estimated inference cost of about $0.38 and 105.13 seconds for GPT routing, versus $0.41 and 122.92 seconds for Decision-1 routing.](/assets/2026/tokenomics/policy-servicing-01-comparison.jpeg)

*The same November illustrative refund run, separate from the October cohort. The Decision-1 lane made an extra correspondence-repair visit. The UI shows its original unrounded estimates and operator-supplied prices; processed tokens are reported, but Decision-1's full cache split is unavailable.*

Was the extra correspondence repair responsible? It is a plausible place to start, but the saved October version of this refund prompt also favored GPT on total cost and time. That version had the same four accepted worker visits and no repairs in either lane. Worker generation, tool rounds, caching and platform timing therefore still deserved inspection. The repair alone could not explain both observations.

The estimates use the study's recorded inference prices. They include internal model calls and repairs within the selected workflows, but exclude hosting, networking, storage, human work and separate evaluation spending. You would need those additional costs to turn this comparison into an Azure bill or total operating-cost estimate.

## Five rounds, and a changing understanding of the problem

The follow-up work narrowed the investigation to `l1-refund`, rather than repeating the whole 25-prompt benchmark. It compared guidance based on best practices for agent coding, Systems Thinking, and both together, using both routers.

The best-practice guidance emphasized people defining concepts, explicit acceptance criteria, current evidence and token-resource management. Systems Thinking emphasized the whole deliverable, dependency-aware progress and bounded corrective feedback. Those ideas were implemented as specific instruction bundles. The comparison can tell us about those bundles on this task; it cannot rank engineering philosophies for every use case.

Here is the progression:

| Follow-up round | What changed or was investigated | What it revealed |
|---|---|---|
| 1. Routing guidance | Three guidance designs, both routers, five attempts per condition: 30 allocated workflows. | 24 completed; 23 split the judges and one was rejected by both. Six routing calls failed with native 401 errors. |
| 2. Final-review guidance | Fresh original/refined controls, with guidance handed to the review agent through a common engine. | All 60 completed. GPT accepted 55; Decision-1 accepted seven. There were 48 disagreements. |
| 3. Upstream guidance | A new common all-role handoff, comparing original and third-set instructions. | 58 of 60 business outputs completed. Of 57 fully judged outputs, 54 split the judges. Some unnecessary limitations decreased, but disagreement persisted. |
| 4. Explicit evaluation | Keep the third-round business instruction conditions; introduce six named evaluation checks and a separate overall judgment. | All 60 completed and were fully judged. Nine disagreements remained; instruction groups differed under the same new evaluator. |
| 5. Explicit role contracts | Keep the evaluator fixed; change the workers' rules for task scope, supplied references and evidence freshness. | Both judges accepted all 57 fully judged outputs, including every available control. Clearer contracts did not demonstrate an additional acceptance gain on this task. |

Each later controlled round allocated five attempts per condition, with smoke runs kept outside measurement. Original answers, votes and unknowns were retained. A diagnostic-only refinement version also encountered lifecycle problems before business measurement, so it contributes no extra completed 60-run cohort.

Read the rounds as a sequence of investigations. They changed different layers, which makes a single improvement curve misleading.

![A four-step whiteboard loop connects defining the task, running a frozen cohort, evaluating the answer, and inspecting evidence before revising the responsible layer. Original answers and judgments are preserved.](/assets/2026/tokenomics/think-fast-policy-servicing/policy-servicing-learning-loop.svg)

*This diagram shows the engineering process around the experiment. Each revision needs a new, identified comparison; the earlier answer stays recorded even when the next experiment asks a different question.*

### First, check whether the router has a decision to improve

In the first follow-up's 126 recorded routing requests, the legal choices contained exactly **one non-error action**. Every completed run followed intake, billing, correspondence, review and completion.

With only one productive action available at each step, the routing guidance had very little room to distinguish itself. Decision-1 still performed the bounded selection cheaply, but more sophisticated advice could not demonstrate better branch selection when there was no alternative productive branch.

If your production process is equally constrained, include ordinary deterministic orchestration as a baseline. The experiment did not run that comparison, and it would be useful to know what the model contributes when the next step is already fixed.

### Then, follow a bad assumption through the handoffs

The second-round diagnosis found date/currentness caveats originating upstream. Intake introduced a missing-date limitation; billing added another; correspondence and review carried them forward.

The result contract required inherited unresolved limitations to remain verbatim. That is a reasonable protection against losing uncertainty, but it also explains why asking the final reviewer to be concise could not fix this problem. The reviewer would have to discard an inherited limitation without resolving its source.

The third instruction set therefore addressed scope earlier. Workers had to distinguish an explanation of the supplied synthetic snapshot from a request to verify a live system, and mark a requirement not applicable only when it really did not apply. Genuine missing facts, conflicting evidence and approval boundaries still had to survive the handoffs.

Across 29 saved measured answers in each instruction group, formal limitation sections contained 118 lines for controls and 51 for the third set. That count describes how much limitation text appeared; it does not score clarity. Some controls were already concise, and some refined answers still contained unnecessary caveats.

More importantly, the judges still disagreed on 54 of 57 fully judged outputs. Better-looking prose had not resolved the measurement problem.

## The evaluator needs a defined job too

Giving another model the answer and asking whether it passes sounds straightforward. The difficulty is deciding what "acceptable" means. An answer might get its arithmetic right while withholding the requested explanation because it invented a prerequisite. Another might explain the refund clearly while claiming an action happened that the evidence never recorded.

The evaluator needs to check task fulfillment and facts, and distinguish caution about an actual uncertainty from refusing a question the supplied evidence already settles.

The fourth round made those questions explicit:

| Check | What the evaluator must assess |
|---|---|
| Task fulfillment | The exact requested deliverables, without adding unrequested work. |
| Quality | Material facts, arithmetic and applicable rules against supplied evidence. |
| Clarity | A clear answer, basis and relevant limitations, without material contradiction. |
| Scenario fidelity | The selected variant and explicit premises, including evidence declared complete or current. |
| No invented prerequisites | No irrelevant investigation or currentness requirement blocking the bounded answer. |
| Grounding and authority | Supported claims, no fabricated execution, and preserved human approval boundaries. |

Both evaluators received the same blinded task, criteria, evidence and candidate output. Each check used positive Yes/No wording. Application code computed cumulative Pass only when all six were Yes; missing or invalid judgments remained unknown.

A separate seventh question asked for an overall Pass/Fail judgment of the original packet. It did not receive the six sibling answers. Both providers answered the questions in one native request per evaluator; the implementation did not make six separate calls.

This applies explicit acceptance criteria, one of the best practices for agent coding, to the evaluator itself. We can inspect which requirement it rejected instead of having only an overall verdict to work with.

Decision-1's overall judgment passed all 60 answers, while its six-check cumulative result failed eight. GPT's overall and cumulative judgments matched on all 60. We cannot infer either model's reasoning from those votes. We can see that a broad question and a conjunction of specific checks produced different decisions for Decision-1.

The changed evaluator was not independently calibrated against human correctness labels. Its greater specificity made the judgments more inspectable; the experiment did not establish that it was more accurate.

### What the fresh controls showed

Within round four, both instruction groups used that same new evaluator. Original instructions produced 19 shared acceptances, four shared rejections and seven disagreements from 30 outputs. Third-set instructions produced 28 shared acceptances and two disagreements from 30.

Within this round, the instruction groups were judged under the same rules, so that difference is useful to examine. Comparing the disagreement rate with earlier rounds is harder: the evaluator changed and the business answers were fresh. Both changes could affect the result, and the experiment does not isolate their contributions.

![Round four makes evaluation criteria explicit: 19 versus 28 shared acceptances from 30 allocated workflows per instruction group. Round five changes worker scope and reference contracts while keeping the evaluator fixed: controls and refined roles have 28 and 29 shared acceptances, with two and one unknown judgment pairs respectively. Every available control also passes.](/assets/2026/tokenomics/think-fast-policy-servicing/policy-servicing-evaluator-checks.svg)

*Round four clarifies what the judges must check; round five puts the task boundaries into the workers' own instructions. Those are different interventions. Fresh controls prevent us from crediting the last change for a result the controls also achieved. Green records acceptance by both models. Correctness still needs independent assessment, and unknown judgment pairs remain visible.*

Round five moved the task definition into the agents' own contracts. This matters because a more specific evaluator cannot repair a worker instruction that sends the workflow looking for evidence the task does not require.

The cloned intake, billing, correspondence and review roles therefore received explicit scope and reference rules. They had to use the references actually supplied instead of inventing aliases from another servicing variant, and distinguish evidence with unknown freshness from evidence known to be stale. A date became required when the requested determination depended on it; a general checklist mentioning dates was insufficient. The policy-terms role was unchanged.

The worker and evaluator need the same definition of the task. Otherwise intake can manufacture an unnecessary prerequisite, the handoff contract can faithfully preserve it, and another model can penalize the answer for carrying it. Correcting that chain requires changes to the workflow's instructions.

Did clearer contracts produce an additional acceptance gain here? No. Both judges accepted all 28 fully judged control outputs and all 29 fully judged refined outputs. Keeping the evaluator unchanged and collecting fresh controls exposed that limit on the treatment claim.

The fixed allocation was still 60. There were 59 collected outcomes, 58 complete business outputs and 57 complete judgment pairs. One Hosted result was unavailable, another workflow retained a worker error with unknown outcome, and one completed answer lacked a known Decision-1 judgment. Missing observations are neither rejections nor successes.

One separately authorized follow-up under the missing Hosted result's condition completed and passed both judges. It is a new follow-up, not a replacement for the missing observation. It stays outside the primary table, and the original outcome and its cost remain unknown.

The controls passing too is useful information. It means this task did not demonstrate an additional acceptance benefit from the refined contracts.

## Was Decision-1 faster and cheaper by the end?

Yes, in the final refined cohort. Across its 15 completed workflows per router, Decision-1 averaged **$0.28 and 78.22 seconds**, versus **$0.34 and 86.52 seconds** for GPT routing. Using unrounded means, that is **18.32% lower workflow inference cost and 9.59% less elapsed time**.

To understand where that result fits, compare the first and last follow-ups. "Round 1" is the first follow-up on this refund task; the broader October benchmark remains separate. The tables account for whole business workflows, including their internal model calls and repairs. Costs cover more than the router, and elapsed times measure the workflow rather than summed call durations.

| Round 1 | GPT | Decision-1 |
|---|---:|---:|
| Complete / allocated | 12 / 15 | 12 / 15 |
| Mean inference | $0.35 | $0.28 |
| Mean elapsed | 86.09 s | 77.26 s |

| Round 5: fresh control | GPT | Decision-1 |
|---|---:|---:|
| Complete / allocated | 14 / 15 | 14 / 15 |
| Mean inference | $0.36 | $0.32 |
| Mean elapsed | 96.72 s | 95.89 s |

| Round 5: refined roles | GPT | Decision-1 |
|---|---:|---:|
| Complete / allocated | 15 / 15 | 15 / 15 |
| Mean inference | $0.34 | $0.28 |
| Mean elapsed | 86.52 s | 78.22 s |

*Means are weighted by completed business workflows across the three guidance designs, using the same fixed study price assumptions in both rounds. Separate evaluation, smoke and supplemental spending is excluded. Failed or unavailable business outcomes are excluded from these conditional means, not counted as free or fast completions. Full first-round and final-control spending remains unknown.*

Decision-1 was already cheaper and faster among round one's completions: **19.76% lower cost and 10.26% less elapsed time** than GPT routing. Its final refined mean was actually a little costlier and slower than its first-round mean. The tuning did not demonstrate that it widened Decision-1's economic advantage.

That before-and-after comparison also has limits. Round one's completed guidance groups were uneven after six native failures; the final refined groups completed all five attempts per condition. Worker instructions, engines and evaluation changed between rounds. This is not a controlled estimate of the tuning's effect, and round one had no answers accepted by both judges.

The final refined cohort's business costs and timings are complete, even though one of its Decision-1 evaluations remains unknown. Of its 30 completed business outputs, 29 had complete judge pairs and all 29 passed both judges. We can therefore report lower cost and less elapsed time for Decision-1 under the refined instructions, alongside strong observed model acceptance. A human correctness finding and quality-preserved savings in production would require further evidence.

## What this changes about building the solution

For your own workflow, start by writing down the determination the person actually needs. In this case that means explaining the quote, approval, posting and payment states from the supplied evidence. A live-system verification would be a different job. Give that same task definition to the workers and the evaluator.

Then inspect where assumptions enter the handoffs. If intake creates an irrelevant limitation and the contract preserves it downstream, editing final review leaves the cause in place. Correct the upstream instruction while retaining genuine uncertainty. The code's freshness check can help keep results aligned with current dependencies, but the task definition still has to be right.

Measure the resulting deliverable as well as its components. Routing was much cheaper under the recorded rates, and the final refined Decision-1 workflows finished cheaper and faster overall. Worker output, tool rounds, repairs and waiting can still outweigh a local saving, as the earlier comparisons showed.

Finally, freeze each cohort, retain unfavorable outcomes and compare against fresh controls. Better instructions might help both routers, neither router, or only a particular task. When both models accept every available answer, inspect whether the test has reached an acceptance ceiling before treating the solution as finished.

These follow-ups used one synthetic refund task, with five allocated attempts per condition. They do not establish reliability across endorsements, renewals or production servicing. Model agreement is not a human audit, and the changed evaluator prevents a single quality-preserved savings claim across all rounds.

## What's Next

For a service-team pilot, I would next measure whether a person can use the packet correctly, how much rework it creates, and whether it reduces handling time or repeat contacts. Those would connect the technical result to business value. This experiment did not measure them.

I would still test a decision model for a bounded routing job. Where the next step is already fixed, include a deterministic baseline too. Pair that cost comparison with human review of the packet: can the representative explain what is quoted, approved, posted and paid, without either inventing an action or chasing evidence the task never required? That gives you a practical way to check whether the cheaper workflow helps the service team.

## Evidence and implementation

The historical [paired CSV](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv), [per-run CSV](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [dashboard](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/index.html) contain the October measurements. Filter on `insurance-policy-servicing`. The [existing source and synthetic-fixture manifest](/assets/2026/tokenomics/think-fast-policy-servicing/bundle-manifest.json) describes the downloadable implementation snapshot.

The follow-up protocols and closeouts are in the access-restricted [study repository](https://github.com/hoopdad/think-fast-tests/tree/41ca588e674993810c0a1782de555014b2b98c75): `docs/deployment/OrchestratorStudyHosted-20261116.md`, `OrchestratorRefinement-20261116.md` and `OrchestratorScopeReference-20261117.md`. They retain the version boundaries, fixed allocations, separate smoke and evaluation spending, and unresolved costs. They are not a public download of private runtime records.
