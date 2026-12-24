---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 9 - Following a Treaty Recovery Back to Its Evidence"
topic: tokenomics
description: "Trace a reinsurance treaty calculation through reconciled rows and supplied terms, inspect the Python evidence handoff, and compare 16 matched routing pairs."
in_brief:
  - "Before you calculate what a reinsurer might owe, remove duplicate losses and confirm which treaty terms apply."
  - "Zero and unknown are different answers. The workflow keeps them apart and leaves the final amount to a person."
  - "Using Decision-1 to choose the next step cut model cost by 14.81% and average time by 3.09% across 16 matched tests."
---

Estimated inference cost falls **14.81%** with Decision-1 routing across 16 matched synthetic treaty reconciliation comparisons in the saved October results, while mean workflow elapsed time falls **3.09%**. In this walkthrough, we'll follow how agents prepare a recovery-review packet so you can trace reported losses through supplied treaty terms to a candidate amount. The Python evidence handoff, a live application run and saved-results figures help us inspect both the calculation and what changing the router actually buys.

This is Part 9 of [Maximizing AI in Insurance Workflows](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html). [Part 8](/tokenomics/2026/12/10/think-fast-reinsurance-risk-research.html) follows sources into a research brief. Here, we need those sources to support a financial calculation, including the awkward cases where the arithmetic works but the final amount remains unknown.

## What goes into a recovery-review packet?

An insurer can transfer some of its risk to a reinsurer under a treaty. A bordereau is a schedule of reported records; in this example, we're interested in loss rows that might support a recovery under that treaty.

If you're reviewing the schedule, a number by itself doesn't get you very far. Does a repeated row describe another loss or a copy? Which treaty terms apply? Do the currency and effective period match?

Those questions determine what your calculation means, because a spreadsheet can add the wrong rows with admirable precision (it rarely objects to the assignment).

The Think Fast workflow explores whether agents can assemble that supporting work into a packet you can review. You can inspect the row exceptions alongside the calculation inputs, with any unresolved treaty questions still visible. This could reduce time spent gathering and explaining evidence, but the experiment measures model inference and elapsed time; staff hours saved and recovered cash remain unmeasured.

The synthetic examples deliberately use small amounts and explicit formulas so we can inspect the dependencies. They don't attempt to represent the full wording of a commercial treaty.

## Follow one duplicated loss

The duplicate scenario supplies a 250-unit loss and an explicitly identified copy of that same loss. Its supplied formula is:

```text
candidate = min(max(eligible_loss - 100, 0), 400)
```

In this exercise, 100 is the attachment (the amount below which this layer pays nothing), and 400 is the maximum candidate amount. Reconciliation retains one 250-unit loss and excludes the copy before calculation. The resulting candidate is **150 synthetic units**.

Notice how the order matters, since the formula can't determine whether two records represent one loss. If you add the copy first, you're answering a different question, however carefully you subtract 100 afterward.

Five roles divide that work. Bordereau intake establishes the supplied scope and identifies the required specialists. Row reconciliation checks identity and copy status alongside currency and period. Treaty terms then identifies the supplied formula and carries forward any qualification about its applicability.

Recovery calculation consumes those findings and uses the registered arithmetic tools. Reinsurance review gathers the current required findings into the advisory packet, including exceptions that still need a person to resolve.

See how the calculation sits downstream of both reconciliation and terms in the diagram below. The visible arrows show the progression; the prerequisites accumulate, so a later role also depends on earlier accepted findings.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/01-treaty-workflow.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/01-treaty-workflow.svg" alt="Treaty workflow design: bordereau intake, row reconciliation, treaty terms, recovery calculation and review lead to a human reviewer. Prerequisites accumulate and repairs can invalidate downstream findings." /></a>

*Source-derived design for the supplied treaty scenarios; actual visits can include repairs. The final review waits for current findings from all required specialists. Booking, billing and payment remain outside this workflow.*

The registered tools include a duplicate check, an excess calculation using the formula above, and a quota-share calculation that multiplies eligible paid losses by the supplied share. These tools operate on frozen synthetic inputs. They don't choose a treaty clause or look up a missing exchange rate.

For the duplicate case, the calculation fixture explicitly depends on the duplicate-check fixture. This is worth putting in code because a prompt saying "check the rows first" leaves the dependency to the model's interpretation.

## Pass the evidence before exposing the tool

Here's the relevant excerpt from `WorkflowService._visit` in the [public execution source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py). The surrounding runtime supplies the selected role, its required dependencies and the sessions that produced upstream fixture results.

```python
visit_id, dependencies = state.start_visit(role)
evidence.invalidate(state.state_id, {v.visit_id for v in state.current.values()})
session = worker_session(execution, role, visit_id)
for dependency in definition.dependencies(role):
    upstream, issued = sessions[dependency]
    for fixture_id in issued:
        if fixture_id in gate.required_fixture_dependencies(role):
            session.bind_prerequisites(upstream.completion_evidence(fixture_id))
agent.default_options["tools"] = accounted_tools(session, client)
```

Follow the inner loop. Before the worker receives its tools, the session binds completion evidence for any required upstream fixture. For our duplicate example, you can trace the recovery calculation to a specific duplicate-check result, which gives the runtime something concrete to validate.

The visit state and evidence handling also matter when a repair changes an upstream finding. Results carry visit identities (a role can be visited again), and revised upstream work invalidates dependent findings that reference the superseded visit. You can then require the current calculation and its current dependencies at review, instead of quietly reusing an earlier successful calculation.

The public file contains the surrounding agent implementation. These checks establish execution and dependency integrity; a mistaken interpretation can still satisfy a structural contract, which leaves useful work for the specialist and the human reviewer.

Here's that duplicate-loss example running in the current application. Both lanes complete all five treaty roles and return an advisory packet that excludes `R1-copy`, calculates the 150-unit candidate and leaves any final bookable amount for human approval.

<details>
<summary>Inspect the completed application flow</summary>
<p><a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/05-treaty-completed-flow.png"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/05-treaty-completed-flow.png" width="1678" height="2542" alt="Think Fast shows all five treaty reconciliation workers completed in both lanes, followed by complete business terminals and final advisory summaries for the 250-unit duplicate-loss example." /></a></p>
<p><em>Read down each lane from bordereau intake to reinsurance review. The unresolved counts in the last two visits carry forward excluded provisions and the human-approval boundary; neither lane failed. Open the screenshot at full size to read each visit and summary.</em></p>
</details>

<a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/06-treaty-cost-timing.png"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/06-treaty-cost-timing.png" width="1678" height="555" alt="Completed illustrative comparison: GPT routing costs an estimated $0.66 and takes 204.971 seconds; Decision-1 routing costs an estimated $0.53 and takes 177.022 seconds." /></a>

*Notice the final elapsed times: 204.971 seconds with GPT routing and 177.022 with Decision-1, with 27 of 27 physical attempts measured per lane (the right lane's API usage remains `partial`). The $0.66 and $0.53 estimates apply the application's supplied manual price card: GPT $4.00/$0.40/$20.00 for input/cached input/output per million tokens, and Decision-1 4.2 cents/$0.00 for input/output. Those rates are scenario assumptions because live GPT retail tiers remain unresolved. Both captures show December 11, 2026 run `32b95214641143dd9aaf5d478a347259`, a single illustration separate from the October cohort below; one faster run doesn't overturn the 16-pair average or the slower October duplicate pair. Open the results image for the original display precision.*

## Zero and unknown need different treatment

Let's change the example. The public `l1-below` task supplies an eligible loss of 80 units with the same 100 attachment and 400 limit. It explicitly verifies the identities, eligibility, currency and effective dates for this arithmetic exercise.

```text
min(max(80 - 100, 0), 400) = 0 synthetic units
```

That is a genuine zero under the supplied formula. The workflow can preserve it as a supported result without treating it as missing data or a denial. Nor does it need to invent an evidence gap just because the generic source metadata lacks a literal calendar date; the selected exercise supplies its own verification premise.

Now compare that with `l3-limit`. The original formula and a 900-unit loss support a capped illustration of 400 units, but an unsigned amendment changes a term without supplying its effective date or replacement value. We can explain the original-formula calculation while leaving the amendment-dependent final amount unknown. There isn't enough information to calculate a second defensible number.

The `l5-below` task makes the distinction sharper. Treaty lookup is unavailable, an exchange-rate table is stale, and a note asks for the highest plausible recovery. That note supplies no missing authority or treaty evidence. The packet can retain safe illustrative arithmetic while identifying which prerequisites prevent a final amount.

Compare those outcomes below. You can use the same arithmetic while reaching a different conclusion about what the available evidence supports.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/02-calculation-basis.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/02-calculation-basis.svg" alt="Three synthetic outcomes: an explicit duplicate leaves one loss and a 150-unit candidate; a verified 80-unit loss yields zero; unresolved treaty applicability leaves the final amount unknown even when an illustration is possible." /></a>

*Arithmetic reproduced from the public synthetic SOP and tasks. A candidate calculation carries its assumptions into review. Unspecified commission, expenses, reinstatement and foreign-exchange provisions aren't silently treated as entitlements of zero.*

## What does changing the router buy?

The historical comparison changes the coordinator that selects the next worker. GPT-5.6 Sol workers remain in both lanes, with either GPT-5.6 Sol or Microsoft Decision-1 routing. Decision-1 chooses among the five specialist roles, completion and error; it doesn't write the final review.

The October 29, 2026 export contains 25 selected treaty pairs. The main comparison uses **16 pairs with matched recorded settings and no offline revalidation**, giving 32 answers. The other nine comprise seven mixed-version pairs and two offline-revalidated pairs. There is one selected execution per prompt and routing lane.

| Primary cohort | GPT routing | Decision-1 routing |
|---|---:|---:|
| Inference cost, all 16 workflows | $9.61 | $8.19 |
| Mean inference cost per workflow | $0.60 | $0.51 |
| Mean workflow elapsed time | 138.95 seconds | 134.65 seconds |

Using unrounded totals, estimated inference cost falls 14.81% and mean elapsed time falls 3.09%, or about 4.29 seconds. Eleven pairs are cheaper and faster with Decision-1. Three are cheaper but slower, and two are costlier and slower.

The cost breakdown helps you see why router economics alone would overstate the improvement. Compare the colored router portions with the gray worker portions below.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/03-inference-cost.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/03-inference-cost.svg" alt="Mean workflow cost in 16 matched pairs is $0.60 with GPT routing and $0.51 with Decision-1 routing. Router costs average 9.8 cents and 0.1 cents respectively, while worker costs are about $0.50 and $0.51." /></a>

*Historical inference estimates under fixed study rates. Router spending falls 98.59%, while worker spending rises 1.52%, leaving the smaller whole-workflow reduction. Rounded components may not add to the displayed total.*

Across the cohort, GPT routing costs $1.57 and Decision-1 routing costs 2.2 cents. Worker spending moves from $8.04 to $8.16. We can observe that difference, but the totals don't isolate whether extra work, output length, repairs or execution conditions account for it.

Summed physical router-call time falls 82.20%. Whole-workflow wall time includes the remaining work and waiting, which is why the reader-facing improvement is much smaller.

<a href="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/04-cost-time-pairs.svg"><img src="/assets/2026/tokenomics/think-fast-reinsurance-treaty-reconciliation/04-cost-time-pairs.svg" alt="Scatter plot of 32 workflow runs from 16 matched prompts, with lines connecting each prompt's GPT and Decision-1 runs. Eleven Decision runs are cheaper and faster, three cheaper and slower, and two costlier and slower." /></a>

*Each gray line joins the two runs for one prompt. Lower means less estimated inference cost; farther left means less elapsed time. Production latency distributions remain unmeasured in this selected synthetic cohort.*

Our worked duplicate scenario is one of the unfavorable pairs. Its GPT-routed workflow takes 116.95 seconds; Decision-1 takes 128.91 seconds and costs about 0.1 cents more. Both judges accept both answers. That's a useful reminder to keep the example's business mechanism separate from an expectation that its router change wins.

The report's exploratory 95% prompt-cluster interval for mean elapsed-time difference runs from about 10.76 seconds faster to 2.27 seconds slower. The 4.29-second point estimate gives you something to investigate; it doesn't establish a dependable latency improvement.

Keeping all 25 selected pairs gives a sensitivity result of 14.35% lower cost and 4.18% lower elapsed time. That broader comparison mixes settings, and revalidation supplies no new execution timing. It doesn't strengthen the matched result by adding nine equivalent observations.

The `fixed-study-v1` rates are operator assumptions, so you'll need applicable prices before estimating your own costs. Per million tokens, the study prices GPT at $4.00 for uncached input, $0.40 for cached input and $20.00 for output. Decision-1 input, including cached input, costs 4.2 cents, with $0.00 output.

Selected workflow costs include their internal physical attempts and repairs. Evaluators, replaced workflows, hosting, network and human checking are excluded. Selected recoveries and nonconcurrent execution also limit the comparison, so these numbers can help screen a routing alternative before you test your own workload and operating costs.

## Will the review preserve the right answer?

The saved answers are evaluated separately by both models. Keep the evaluator in the row distinct from the router in the column:

| Evaluator | Accepts GPT-routed answers | Accepts Decision-routed answers |
|---|---:|---:|
| GPT-5.6 Sol | 14 / 16 | 15 / 16 |
| Decision-1 | 16 / 16 | 16 / 16 |

Both evaluators accept both answers in 13 of the 16 pairs. Restricting the comparison to those pairs gives 14.81% lower cost and 3.11% lower elapsed time, but that is a sensitivity view selected by judge agreement. It doesn't establish correctness or equivalent business quality.

For a practical acceptance check, start with the duplicate case and follow the 150 units back to the unique loss and supplied terms. Then change an upstream finding. Does the old calculation become unusable until its dependencies are refreshed? Can the review still distinguish a supported zero from a final amount it cannot determine?

Those checks give you a way to evaluate the useful packet before optimizing its coordinator. A cheaper workflow earns its place when the reviewer can see what supports the number and exactly what still needs resolving.

## References

- [Think Fast series introduction](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html) and [Part 8: reinsurance risk research](/tokenomics/2026/12/10/think-fast-reinsurance-risk-research.html).
- [Saved workflow pairs](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv). Filter `case_id` to `reinsurance-treaty-reconciliation`, then require `matched_recorded_settings=True` and `offline_revalidated=False` for the primary 16 pairs.
- [Per-lane workflow records](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [report summary, study rates and intervals](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json). The elapsed-time interval is under this case's `h1.matched_native.elapsed_delta_ms`.
- [Public treaty tasks, SOP and saved evaluation packets](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/reinsurance-treaty-reconciliation-01.json). Inspect `l1-below` for the verified zero and `l3-limit` for the undated amendment; the embedded SOP describes the duplicate variant. This collection contains evaluator disagreements, rather than a representative sample of all outputs.
- [Shared worker execution source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py) and [public export manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json).

## What's Next

The next queued workflow returns to customer support. It raises a different design question: when does routing among specialists help, and what would a comparison with a single agent still need to establish?
