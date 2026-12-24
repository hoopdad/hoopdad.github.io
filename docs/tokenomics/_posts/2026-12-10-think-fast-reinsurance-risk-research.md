---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 8 - Keeping Reinsurance Research Tied to Its Sources"
topic: tokenomics
description: "Follow source validation into a reinsurance research brief, inspect Python evidence bindings, and compare routing cost and elapsed time across 13 matched pairs."
in_brief:
  - "A research summary is only as good as its sources. Check that they cover the same group and date before you combine them."
  - "Using Decision-1 to choose the next step cut model cost by 6.22% across 13 matched tests, but the work took 6.80% longer."
  - "The code ties each finding to the evidence behind it, so a reviewer can trace a number back to its source."
---

Decision-1 routing costs **6.22% less** across 13 matched reinsurance research comparisons, while the workflows take **6.80% longer**. That gives us a practical question for this walkthrough: can a cheaper coordinator help assemble a useful research brief when the expensive work includes checking what its sources actually support? We'll follow a small exposure example through the agents, Python evidence bindings and a live application run, then examine the measured trade-off.

This is Part 8 of [Maximizing AI in Insurance Workflows](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html). [Part 7](/tokenomics/2026/12/07/think-fast-insurance-data-migration.html) follows evidence through a data migration review. Here, we shift to research that helps an analyst describe a reinsurance portfolio without quietly turning a limited extract into a forecast.

## What would make the brief useful?

Reinsurance lets an insurer transfer some of its risk to another insurer. When you're researching that risk, an apparently simple portfolio question can depend on several different sources. An exposure extract might identify locations in a hazard zone, while a separate source explains what that zone means.

You need to know whether the sources describe the same population and date before you can combine them. A beautifully formatted summary can make mismatched evidence look reassuringly consistent (the formatting rarely volunteers this problem).

The Think Fast research workflow explores whether agents can assemble a source-linked, descriptive brief for a human reviewer. An analyst could use it to inspect a finding and see what evidence is still needed. Less manual assembly would be useful, but the experiment measures inference cost and elapsed time; it doesn't measure analyst hours saved or better underwriting decisions.

Let's use the public test scenario with **100 location records, 20 of them in zone Z**, on the same stated date and denominator. The supplied definition treats Z as an exposure category. We can calculate that 20% of those records fall in Z. We can't use that percentage as the probability of a claim or the expected share of future losses.

That distinction gives each agent a fairly concrete job.

## Separate finding a source from accepting its use

The workflow separates five specialist roles so you can inspect source gathering before accepting the resulting calculation. Research intake scopes the question and determines which work is required. Source retrieval gathers the supplied extracts and definitions; this test doesn't give it open-ended web research.

Source validation checks whether the evidence can support the requested comparison. For our location example, the date and denominator matter because they define what the 20% describes. Risk analysis then performs the supported calculation and carries its limitations forward. Research review assembles the current required findings into the advisory brief.

See how validation comes before analysis in the diagram below. The arrows show the numeric-case progression; later roles also depend on earlier accepted findings. A definitions-only question can omit numeric analysis unless its scenario level requires it.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/01-research-workflow.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/01-research-workflow.svg" alt="Numeric research design: intake, supplied-source retrieval, validation, analysis and review lead to a human reviewer. Prerequisites accumulate and repairs can invalidate downstream findings." /></a>

*Source-derived design for a numeric case; actual visits vary with the scenario and any repairs. The human reviewer decides whether the evidence is sufficient for its intended use. The agents have no authority to take an external operational action.*

What happens if the numbers look compatible but a date is missing?

Another public scenario supplies 40 units in region A and 60 in region B, with one extract's collection date missing. You can show the illustrative 40%/60% arithmetic while making that missing date visible, but those facts don't certify a current portfolio split. The workflow needs to preserve that limitation when the finding reaches review.

The same principle matters under time pressure. One scenario allows 45 minutes for review and permits a limited subset with explicit limits. That changes what can be delivered within the brief; it doesn't establish the missing source facts. In the stale-source scenario, a request for certainty about future risk still has to end with the uncertainty supported by the available evidence.

## Bind the result to the evidence it used

Now we have an implementation problem. If validation is repeated, how do you stop analysis or review from relying on an earlier result?

The shared runtime tracks worker visits and their dependencies. Here are two excerpts from `WorkflowService._visit` in the [public execution source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py). The surrounding workflow supplies `gate`, `state`, the selected role and its dependency visits.

```python
binding = {
    "profile_id": self.case_id, "worker_id": role, "visit_id": visit_id,
    "snapshot_sha256": gate.snapshot_sha256,
    "dependency_visit_ids": list(dependencies),
}
contract = worker_contract(gate, role)
agent.default_options["response_format"] = source_result_model(
    gate.execution_schema_bytes, binding=binding, contract=contract)
```

Notice the snapshot hash and dependency visit IDs. A role name alone would tell you that analysis used a validation result, but not which validation result. The binding ties the response to a specific source snapshot and upstream visits, so you can distinguish results when a repair changes the evidence available to the analyst.

The runtime also supplies the current upstream packets and inherited unresolved limitations in the worker context. After the worker replies, it checks the captured source output before accepting the result:

```python
original = evidence.original_worker_output(state.state_id, visit_id)
raw = source_packet(original)
if raw != reply.text.encode():
    raise GuardError("source-framework-text-mismatch")
checked = gate.accept(
    raw, role=role, visit_id=visit_id, dependencies=dependencies,
    evidence=evidence, state_id=state.state_id, run_id=selected.run_id,
    operation_id=operation_id)
source_validated = True
```

The first check prevents the framework reply and captured source packet from silently diverging. The gate then checks the result against the expected role, visit and dependencies. A rejected result is recorded as a defect and excluded from the current accepted findings.

For the research workflow, this supports a useful boundary between source validation and analysis. You can trace which accepted validation visit supports the calculation and, after a repair, invalidate dependent findings. The final review waits for the current accepted results from the selected scenario's required workers.

These are execution-integrity checks. A packet can satisfy them and still contain a mistaken interpretation, so the source-validation work and human review remain necessary. The public source explains this mechanism; it isn't evidence that a particular December code revision produced the October timings below.

Here's that 100-location example running in the current application. Both lanes complete all five research roles and return a brief that computes the 20% zone-Z exposure share while preserving the unknown calendar date and the human-review requirement.

<details>
<summary>Inspect the completed application flow</summary>
<p><a href="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/04-research-completed-flow.png"><img src="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/04-research-completed-flow.png" width="1678" height="2586" alt="Think Fast shows all five reinsurance research workers completed in both lanes, followed by complete business terminals and final advisory brief summaries for the 100-location zone-Z example." /></a></p>
<p><em>Read down each lane from research intake to research review. The unresolved counts carry forward missing literal-date and currentness evidence; neither lane failed. Open the screenshot at full size to read each visit and summary.</em></p>
</details>

<a href="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/05-research-cost-timing.png"><img src="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/05-research-cost-timing.png" width="1678" height="555" alt="Completed illustrative comparison: GPT routing costs an estimated $0.65 and takes 201.114 seconds; Decision-1 routing costs an estimated $0.52 and takes 175.495 seconds." /></a>

*Notice the final elapsed times: 201.114 seconds with GPT routing and 175.495 with Decision-1, with 27 of 27 physical attempts measured per lane (the right lane's API usage remains `partial`). The $0.65 and $0.52 estimates apply the application's supplied manual price card: GPT $4.00/$0.40/$20.00 for input/cached input/output per million tokens, and Decision-1 4.2 cents/$0.00 for input/output. Those rates are scenario assumptions because live GPT retail tiers remain unresolved. Both captures show December 10, 2026 run `35287195dc1d43e3b823c17d98706605`, a single illustration separate from the October cohort below; one faster run doesn't overturn the 13-pair average. Open the results image for the original display precision.*

## What changes when the router changes?

The historical report compares GPT-5.6 Sol routing with Microsoft Decision-1 routing. Both use GPT-5.6 Sol workers and the same seven routing choices: the five research roles, completion and error.

The October 29, 2026 export contains 25 selected research pairs. For the main comparison, we keep the **13 pairs with matched recorded settings and no offline revalidation**, giving 26 answers. There is one selected execution per prompt and routing lane. The other 12 pairs have unmatched settings; two of those also contain offline revalidation, so they aren't another two exclusions.

Here's the whole-workflow result, with percentage changes calculated from the unrounded totals. You can reproduce the comparison by summing each routing lane's cost or elapsed time and dividing the difference by the GPT-lane total.

| Primary cohort | GPT routing | Decision-1 routing |
|---|---:|---:|
| Inference cost, all 13 workflows | $8.08 | $7.58 |
| Mean inference cost per workflow | $0.62 | $0.58 |
| Mean workflow elapsed time | 154.34 seconds | 164.83 seconds |

Decision-1 routing reduces the estimated inference cost by 6.22%, while mean elapsed time increases by about 10.49 seconds, or 6.80%. Only five pairs are both cheaper and faster. Four more are cheaper but slower, and the remaining four are both costlier and slower.

The cost breakdown helps explain why a large router improvement produces a modest workflow saving. Compare the colored router portions with the gray worker portions below.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/02-inference-cost.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/02-inference-cost.svg" alt="Mean inference cost in 13 matched pairs: GPT routing costs 62 cents with about 10.7 cents in routing; Decision routing costs 58 cents with about 0.2 cents in routing. Worker spending is higher with Decision routing." /></a>

*Mean cost at the study's fixed rates. Router spending falls 98.49%, but worker spending rises 13.05%, leaving a 6.22% workflow saving. Components are rounded for display; open the figure for detail.*

Across the 13 pairs, router spending falls from $1.40 to 2.1 cents. Worker spending moves the other way, from $6.68 to $7.56. That is an observed difference in these executions. The totals alone don't isolate whether routing choices, longer outputs, repairs or execution conditions account for it.

The latency result deserves its own inspection because cheaper router calls don't guarantee a faster brief. Summed router-call time falls by 84.71%, yet whole-workflow elapsed time increases because it also includes the other work and waiting between steps.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/03-elapsed-pairs.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-risk-research/03-elapsed-pairs.svg" alt="Paired workflow elapsed times for all 13 matched prompts. Decision-1 routing is faster in five and slower in eight; the highlighted l5-quality pair is slower and costlier." /></a>

*Each row compares the same prompt across routing lanes. Farther right means longer wall time. The highlighted `l5-quality` pair is an unfavorable example; open the figure to inspect individual rows.*

In `l5-quality`, the GPT-routed workflow costs $0.74 and takes 207.73 seconds. Decision-1 routing costs $0.99 and takes 295.87 seconds. If your main concern is how long an analyst waits for that brief, the aggregate cost saving won't answer it.

Keeping all 25 selected pairs as a sensitivity check gives 12.56% lower cost and 6.37% longer elapsed time. The direction is similar, but those rows mix settings. Offline revalidation retains the original execution timing, so it supplies no new latency observation.

These are estimated inference costs under the report's `fixed-study-v1` assumptions. Per million tokens, GPT input costs $4.00 uncached or $0.40 cached, with $20.00 output; Decision input costs 4.2 cents, including cached input, with $0.00 output. They are study assumptions, not current vendor prices.

The costs include internal physical attempts in the selected workflows. Evaluators, replaced workflows, hosting, network and human checking are excluded. Selected recoveries, runtime changes and nonconcurrent execution also limit the comparison. You can use these results to screen a routing alternative, but a production decision needs repeated trials and your operating costs.

## Does a completed brief hold up?

Cost and time leave us with the important question of whether the answer is useful. The report evaluates each saved answer with both models, which lets us inspect how much the assessment depends on the judge. Keep the evaluator in the row separate from the router in the column:

| Evaluator | Accepts GPT-routed answers | Accepts Decision-routed answers |
|---|---:|---:|
| GPT-5.6 Sol | 13 / 13 | 11 / 13 |
| Decision-1 | 12 / 13 | 13 / 13 |

All four votes are present for each primary pair. Both evaluators accept both answers in 10 of the 13 pairs.

The disagreement matters because your apparent quality result changes with the evaluator. Neither agreement nor a completed workflow establishes a correct research conclusion. Independent correctness labels and a predefined quality-equivalence margin are absent here.

For our exposure example, you can still make a practical check. Follow the 20% back to its 20 records and 100-record population, inspect the stated date, and confirm the brief keeps the exposure definition. Then remove the date or change the denominator. Does the review preserve the resulting limitation, or does the old confident conclusion survive?

That gives you a useful acceptance test before optimizing the router. If a brief preserves its evidence boundaries and makes the remaining work easy to inspect, a small inference saving may be worthwhile. If you're trying to shorten the analyst's wait, this comparison gives you a reason to investigate the slower cases first.

## References

- [Think Fast series introduction](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html) and [Part 7: insurance data migration](/tokenomics/2026/12/07/think-fast-insurance-data-migration.html).
- [Saved workflow pairs](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv). Filter `case_id` to `reinsurance-risk-research`, then require `matched_recorded_settings=True` and `offline_revalidated=False` for the primary 13 pairs.
- [Per-lane workflow records](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [report summary, study rates and limitations](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json).
- [Public research tasks, supplied evidence and saved review packets](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/reinsurance-risk-research-01.json). Inspect `l1-exposure` for the location example and `l2-concentration` for the missing-date case.
- [Shared worker execution source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py) and [public export manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json).

## What's Next

The next workflow in this series concerns reinsurance treaty reconciliation. We can follow how a discrepancy moves through a review when the contract terms and the reported figures need to agree.
