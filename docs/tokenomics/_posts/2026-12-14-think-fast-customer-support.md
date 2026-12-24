---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 10 - When Customer Support Needs Specialists"
topic: tokenomics
description: "Follow the six-role customer-support workflow, inspect its completion rule, and compare 22 matched routing pairs without assuming a multi-agent advantage."
in_brief:
  - "Simple support questions need only a few specialist agents. Mixed questions may need all of them."
  - "Using Decision-1 to choose the next step cut model cost by 19.98% and average time by 8.92% across 22 matched tests. Five ran slower."
  - "I did not test whether six agents beat one well-equipped agent. That is still an open question."
---

Changing the router in a six-role customer-support workflow produced a **19.98% lower inference estimate and 8.92% lower average elapsed time** across 22 matched prompt pairs. In this experiment, we can follow the specialists' responsibilities and code, then use the measured comparison to decide whether cheaper routing deserves a closer look in your support workflow.

This is Part 10 of [Think Fast](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html). The GPT workers stay in both versions; the comparison changes the model choosing their next action.

That's encouraging for routing. Whether six roles beat one well-equipped support agent is still an open question. The experiment didn't include that comparison, and a simple notification question makes it pretty easy to see why we'd want one.

## What would we ask this system to do?

Here's a question from the saved support evaluation:

> My workspace is open in a browser, but I am not receiving desktop notifications. What setting should I check first?

You could probably give useful initial guidance without assembling a committee. Check whether the browser allows notifications for that site, then work through the other settings if it does. We don't know the browser, operating system or workspace product, so naming a very specific menu would require a little imagination. Usually not the support feature we're looking for.

Now add a billing question, a plan change and a request to escalate an unresolved issue. The answer has several jobs. It needs to separate what we know from what we'd need to verify, avoid inventing prices or policy, and leave the next person with something usable.

That's the reason for the specialist design in this test. Intake establishes the request and its gaps, then billing, technical, sales and escalation workers produce guidance for their respective parts. A final support-review worker brings the required results together and checks for contradictions or unresolved facts.

A support handler could use that output to prepare a response without sorting through the whole conversation again. That's the potential value. If you're making a business case, we'd still need to measure staff minutes saved or first-contact resolution alongside the model spending and workflow time measured here.

Although this series has mostly followed insurance workflows, these are generic, synthetic workspace-support questions. They aren't insurance customer records. They also belong to the registered **six-role `customer-support`** workflow, which is separate from Think Fast's original five-role `customer-support-demo`.

## Six roles doesn't mean six visits every time

The support corpus combines five categories with five source-defined levels, giving us 25 prompts. Category determines which specialist results are required.

A technical question needs intake, technical guidance and support review. A mixed question requires all four specialists. Billing guidance has no reason to visit a straightforward notification question just to fill a seat.

<figure>
  <img src="/assets/2026/tokenomics/think-fast-customer-support/01-support-workflow.svg" alt="Support intake selects the required billing, technical, sales or escalation specialists, whose current results feed support review before a human takes external action." />
  <figcaption>Required dependencies in the support design. Branches show possible specialist paths, not parallel execution or an observed run. Mixed requests require all four specialists.</figcaption>
</figure>

Notice the boundaries in the diagram. Technical guidance suggests bounded checks without declaring an unverified root cause. Sales guidance can compare options conditionally, but it can't invent the feature list or price. Escalation guidance prepares a handoff for a human to deliver (the ticket doesn't send itself).

Support review is another worker in this process. It's useful for bringing the pieces together, but it isn't an independent quality judge. Nor does reaching review mean the user's notification problem has been fixed. With only the question and its safety constraints available, useful conditional advice may be all the workflow can reasonably produce.

Before deciding how many agents to deploy, you can ask what separate deliverable each role owns and what evidence it needs. If we can't answer those questions, the agent count isn't telling us much.

## Completion needs more than a confident router

The application has to know when the required work is current. Otherwise, a router could choose to finish after intake, or a review could quietly depend on a specialist result that has since been replaced.

The inspected support implementation tracks required workers and the particular dependency visits their results used. Its guards enforce prerequisites and currentness separately from the router's choice, so the final review brings together the required results for this request. If you replace an upstream result, the old review can't quietly count as current.

Here's how the support-specific completion condition is expressed in the [retained public native adapter](/assets/2026/tokenomics/think-fast-tests/src/think-fast-usecase-one/native.py). This excerpt is from `prepare_native`; `case_id` identifies the workflow and `context` supplies its routing guidance:

```python
instructions = "Select the next permitted workflow action."
if case_id == "use-case-one":
    instructions += " " + context.get("routing_guidance", "")
    completion = (
        "All required workers, including final support-review, have "
        "accepted current outputs and completion_ready is true.")
```

The adapter then gives Decision-1 criteria for the available choices. `choices` and the encoded `state` come from the runtime; the worker descriptions tell the router what each selected role is meant to contribute:

```python
criteria = {
    choice: (
        completion if choice == "complete" else
        "An unrecoverable execution failure prevents every remaining "
        "permitted worker, repair and terminal completion within the budgets."
        if choice == "error" else
        f"Required worker {choice} is pending or has a reported repairable "
        "defect, and its prerequisites are satisfied. Run this worker to "
        "produce its own required advisory deliverable. "
        + context["choice_descriptions"][choice])
    for choice in choices}
body = {
    "model": "decision-1", "state": encoded(state).decode(),
    "questions": {"next": {
        "type": "choice", "instructions": instructions,
        "criteria": criteria,
    }},
}
```

The important part is what we're asking this model to decide. It selects the next permitted action. The GPT workers still generate the support guidance, and the application still decides whether their results satisfy the workflow's completion rules.

The public adapter is a historical snapshot, and current source has since evolved. You can use these excerpts to inspect the support-review requirement at the routing boundary without assuming this snapshot describes every historical deployment. The runtime guards remain important because describing a rule to a model doesn't enforce it.

Here's the notification question running through the current application. In both lanes, intake leads to technical guidance and then support review. Billing, sales and escalation sit this one out. Notice that the completed response still proposes a check; nobody has changed the browser setting or confirmed that notifications work.

<details>
  <summary>Inspect the completed application flow</summary>
  <figure>
    <a href="/assets/2026/tokenomics/think-fast-customer-support/04-support-completed-flow.png"><img src="/assets/2026/tokenomics/think-fast-customer-support/04-support-completed-flow.png" alt="Completed customer-support notification example: GPT and Decision-1 each route through support intake, technical guidance and support review before returning conditional advice." /></a>
    <figcaption>December 16 illustrative run, <code>2040c807f6a042288d4fd969350d3b6e</code>, preset <code>l1-technical</code>. Both lanes finish with GPT-5.6 Sol workers. The worker-reported unresolved-question counters aren't correctness scores. Open the full-size image to read the visits.</figcaption>
  </figure>
</details>

## What changed in the measured comparison?

The [October analysis bundle](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json) contains 25 selected customer-support pairs. Twenty-two have matched recorded settings and native evaluator results. Three have mixed versions, so those stay out of the primary comparison.

Each pair uses the same prompt and GPT worker models in both lanes. One lane uses GPT routing and the other Microsoft-Decision-1. Their paths and worker spending can diverge as they make different decisions. There's one selected execution per prompt and lane here, so this isn't a repeated-trial reliability study.

| Across 22 matched pairs | GPT routing | Decision-1 routing |
|---|---:|---:|
| Total workflow inference estimate | $3.07 | $2.46 |
| Mean estimate per workflow | $0.14 | $0.11 |
| Mean workflow elapsed time | 53.77 seconds | 48.97 seconds |
| Prompts cheaper and faster with Decision-1 | - | 17 of 22 |
| Prompts cheaper but slower with Decision-1 | - | 5 of 22 |

Using the unrounded totals, the estimate falls **19.98%**, while mean elapsed time falls **8.92%**, or about 4.80 seconds per workflow.

These estimates use the study's fixed rate card, so you'll need applicable prices before budgeting your own workload. Per million tokens, the assumed GPT rates were $4.00 input, $0.40 cached input and $20.00 output. Decision-1 input and cached input were 4.2 cents, with $0.00 output. The workflow totals include selected internal physical attempts and repairs. Evaluators, replaced workflow executions, hosting, network and human work are outside these numbers.

<figure>
  <img src="/assets/2026/tokenomics/think-fast-customer-support/02-workflow-cost.svg" alt="Mean workflow inference estimate falls from about 14 cents to 11 cents; most of the reduction comes from the routing component, while GPT worker spending stays similar." />
  <figcaption>Recomputed from the 22 matched prompt pairs. Bar lengths use unrounded values; displayed amounts are rounded. Both lanes retain GPT workers.</figcaption>
</figure>

Compare the colored router portion with the gray worker portion above. Across those 22 workflows, router spending drops from $0.64 to 0.8 cents, a 98.75% reduction using unrounded values. Worker spending moves slightly in the other direction, from $2.43 to $2.45. That's why the workflow saves roughly 20% even though its router becomes much cheaper.

The time comparison works much the same way. Summed physical router-call latency is 83.53% lower, but whole-workflow elapsed time is only 8.92% lower. Routing is one part of the work, and changing it doesn't make the remaining model calls disappear.

For the separate December 16 illustration above, the application reports 61.10 seconds with GPT routing and 54.92 seconds with Decision-1. Applying the same study rates gives estimates of 7.4 cents and 6.6 cents. This one run helps us inspect the current application's behavior; it isn't another observation in the October comparison.

<figure>
  <a href="/assets/2026/tokenomics/think-fast-customer-support/05-support-cost-timing.png"><img src="/assets/2026/tokenomics/think-fast-customer-support/05-support-cost-timing.png" alt="The same completed support run shows manual-price inference estimates, final elapsed time, processed tokens and physical-attempt coverage for GPT and Decision-1 routing." /></a>
  <figcaption>Same December 16 run, <code>2040c807f6a042288d4fd969350d3b6e</code>. The manual card uses $4.00 input, $0.40 cached input and $20.00 output per million GPT tokens; Decision-1 uses 4.2 cents input and $0.00 output per million. Live GPT retail pricing was unresolved. Both lanes show measured tokens for 16/16 physical attempts, but the right lane's API usage status remains <code>partial</code>. These are inference estimates, not an actual bill; the screenshot preserves the UI's unrounded amounts.</figcaption>
</figure>

## Where the averages stop being helpful

All 22 matched Decision-1 workflows were cheaper. Five were slower.

For `l3-escalation`, for example, the estimate falls from $0.11 to $0.10 while elapsed time rises from 44.09 to 52.96 seconds. If your escalation target depends on response time, you'll want to inspect those slower prompts before accepting the average saving as sufficient.

<figure>
  <img src="/assets/2026/tokenomics/think-fast-customer-support/03-cost-time-pairs.svg" alt="Paired cost and elapsed-time observations for 22 support prompts show lower estimated cost in every Decision-1 run, with five runs moving right to a longer elapsed time." />
  <figcaption>Each line joins the two selected runs for one prompt. Moving down reduces estimated cost; moving left reduces elapsed time. The five slower Decision-1 observations remain in the comparison.</figcaption>
</figure>

Including all 25 selected pairs gives a 20.74% cost reduction and 5.48% lower mean elapsed time. That supports the same broad direction, but those three mixed-version pairs don't become equivalent observations just because the totals look convenient.

The report's exploratory 95% prompt-cluster bootstrap interval for the matched mean elapsed difference runs from about 8.01 seconds faster to 1.89 seconds faster. It describes variation across this selected cohort. It doesn't tell us how a production queue will behave under load.

## Did the support answers hold up?

The two evaluators don't give us quite the same answer.

Across the 44 primary answers, GPT accepted all 22 from each routing lane. Decision-1 accepted all 22 GPT-routed answers and 20 of the 22 Decision-1-routed answers. Those are votes on saved answers, not independent correctness labels.

The notification question is one of the disagreements in the [public saved-answer packet](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/customer-support-01.json). The Decision-1-routed answer proposes checking the site's browser notification permission first. It treats that as a proposed check rather than a confirmed cause and leaves room for further troubleshooting.

GPT accepted it. Decision-1 produced an exact 0.5/0.5 Pass/Fail tie, which the recorded selection mapped to Fail. Neither evaluator supplied a rationale, so we can't honestly explain the disagreement by inventing one.

Here's where you can bring a support reviewer into the comparison. Was the initial check reasonable? Did it imply product knowledge the system didn't have? Did it make a safe next step easy to follow? Reviewing the answer against its available evidence gives you a way to investigate the disagreement.

If we restrict the matched cohort to the 20 pairs where both answers received both accept votes, the estimate is 20.56% lower and mean elapsed time is 9.17% lower. That's a useful sensitivity check. Selecting for evaluator agreement still doesn't establish correctness or prove the issue was resolved.

## Where would a single agent fit?

For the notification question alone, you could start with a single agent and the same evidence boundaries. Separating intake, technical guidance and review might be worthwhile, but we'd need to earn that extra coordination.

Mixed requests are a more interesting candidate. Separate billing, technical, sales and escalation deliverables give us places to apply different evidence rules and inspect what went missing. A technical manager can reason about who owns each part and what must be verified before someone sends the response.

To compare that fairly, we'd give a single-agent baseline the same prompts, evidence access, output requirements and review standard. We'd measure inference cost, elapsed time, unsupported claims and the effort a human spends turning its answer into usable guidance. That comparison hasn't been run here.

For an existing six-role support design, these results give you a reason to test Decision-1 routing while keeping GPT workers. Start your review with the five slower prompts and the saved evaluator disagreements, since they're the observations most likely to complicate a decision based on averages.

## References

- [Saved workflow pairs](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv). Filter `case_id=customer-support`, `matched_recorded_settings=True` and `offline_revalidated=False` for the 22 primary pairs.
- [Per-lane workflow records](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [summary with rates and intervals](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json). The interval is under `cases.customer-support.h1.matched_native.elapsed_delta_ms`.
- [Public support adapter](/assets/2026/tokenomics/think-fast-tests/src/think-fast-usecase-one/native.py) and [export manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json). The article excerpts `prepare_native` with indentation removed.
- [Saved support disagreement packet](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/customer-support-01.json). Inspect `l1-technical` for the notification question and both votes. This packet contains the two disagreement answers, rather than a representative sample of all outputs.

## What's Next

Customer support brings the series back to a practical design question. Before optimizing a router, we need to know why the work is split that way and what a completed result actually means. Then we can compare cheaper routing against something more useful than an impressive agent count.

The [previous installment on treaty reconciliation](/tokenomics/2026/12/11/think-fast-reinsurance-treaty-reconciliation.html) applies that reasoning to a different evidence problem. For this support workflow, the next useful experiment would be the single-agent comparison above, with human review effort included. You could then decide whether the separate specialist results justify the coordination they require.
