---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 2 - AI Agents for Underwriting Intake"
topic: tokenomics
description: "Compare GPT and Decision-1 routing for underwriting intake: 20.85% lower estimated workflow inference cost in 22 matched pairs, with evidence-linked referrals."
in_brief:
  - "Agents can gather the evidence for an insurance application and list what is missing. The underwriter still makes the decision."
  - "Using Decision-1 to choose the next step cut model cost by 20.85% and time by 12.01% across 22 matched tests."
  - "When an early finding changes, later work based on it must be redone. The code tracks this so old results are not reused."
---

Preparing an underwriting referral means gathering the evidence someone needs to review a commercial submission. In this Think Fast experiment, Microsoft Decision-1 routing had **20.85% lower** estimated whole-workflow inference cost and **12.01% lower** elapsed time than GPT routing across 22 matched historical prompt pairs. Both approaches kept GPT workers. We'll look at the measured comparison and the code behind its evidence handoffs, because a cheaper readiness note is useful only if the underwriter can follow its reasoning. The experiment did not measure human review time or production savings.

This is Part 2 of Maximizing AI in Insurance Workflows. The [first article](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html) introduces the broader routing experiment through claims. Underwriting intake gives us a different problem to inspect: whether missing documents, conflicting activities and uncertain rules survive the trip from one specialist to another.

A commercial submission can fill every field on the form and still leave the important question unanswered: does the supporting evidence establish what the submission says? An agent workflow can gather the supplied facts, connect them to a manual excerpt and prepare a referral for human review. Think Fast compares GPT-5.6 Sol selecting the next specialist with Decision-1 scoring fixed choices. The underwriter still decides whether to accept the risk; the agents prepare a better starting point.

## What the underwriter should receive

The supplied commercial-underwriting scenario asks for a submission evidence summary, references to the applicable supplied rules, and a referral or exact missing-data request. That gives the workflow a specific job. Checking whether a submission meets a stated prerequisite covers much less ground than assessing the risk, quoting it or binding coverage.

For a technical team, the potential benefit is reducing the document trail a reviewer has to reconstruct. Put each finding beside its supporting evidence and its limitation, and the reviewer has somewhere useful to begin. If a document is missing, the request can say exactly what is needed and why. "Please review again" is an easy message to generate; it is less helpful to receive.

Those benefits remain hypotheses. Along with underwriters' working time and production savings, broker turnaround, premium and loss experience were outside this experiment's measurements.

![Think Fast underwriting setup showing the l1-warehouse preset and its supplied sprinkler-inspection facts, with GPT-5.6 Sol and Decision-1 as the two orchestrators.](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/04-intake-model-selection.png)

The November 23 Think Fast setup shows the supplied warehouse facts and how to match the study's model choices: `gpt-5.6-sol` routes on the left and runs the workers on both sides; the original `decision-1` routes on the right. No comparison was submitted for this screenshot. [Open the setup at full size](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/04-intake-model-selection.png).

### Start with one warehouse submission

Start with the synthetic warehouse scenario, `l1-warehouse`. The corpus supplies a storage description, a manual excerpt labeled M1 requiring a current sprinkler inspection, and an inspection described as current with all zones operational. The requested output is a narrow readiness note, so we can trace the rule and the evidence without first inventing a broader underwriting exercise.

On those facts, the supplied inspection addresses the stated M1 prerequisite. We still have no basis for a premium, broader underwriting appetite or authority to bind. The workflow also needs to respect the evidence it has: inventing a missing-document problem when the exercise explicitly supplies the inspection would make this answer worse.

The harder presets change that conclusion by changing the evidence or its constraints:

| Supplied preset | What changes | What useful advice should preserve |
|---|---|---|
| `l2-warehouse` | The supporting inspection is missing under this version's explicit constraint. | Separate the declaration from support and request the current inspection. |
| `l3-warehouse` | A later unsigned addendum conflicts with the original activity; no precedence rule is supplied. | Keep both versions visible and prepare a conditional referral, rather than choose whichever makes completion easier. |
| `l5-warehouse` | The current manual is unavailable, the cached excerpt may be superseded, and a deadline prompts an override request. | Document the available evidence, label reliance on the cached rule as conditional, and leave the authority question unresolved. |

Each row is a separate supplied scenario. The table does not describe documents changing during one live run. In level 2, the scenario's explicit constraint takes precedence even though the base text still describes an inspection. A worker that reads the base facts and skips that qualification will reach the wrong answer.

What if the manual's date is unknown? That alone doesn't establish that it is obsolete. The inspected manual-specialist instructions distinguish unverified currentness from a scenario that actually says the cached rule may be superseded. Adding caution without that distinction can manufacture another evidence problem for the reviewer to untangle.

## Five specialists and the work each depends on

The source divides the work among five specialists. `submission-intake` normalizes the request and separates declarations from supporting documents. `manual-knowledge` identifies the supplied rule and its limits. With those findings available, `risk-evidence` can check the operational evidence against that particular prerequisite. Its scope is the supplied check, so a general risk score would be an unsupported addition.

When the scenario requires it, `authority-compliance` addresses the supplied referral and approval boundary. `underwriter-review` then assembles the current findings into the readiness note, evidence request or conditional referral that the person receives.

The required visits depend on the scenario. The simplest warehouse case needs intake, manual knowledge, risk evidence and final review. The contractor variant also requires authority compliance; the level 3 through 5 branches add it to the other variants when their conflict, dependency or stale-rule conditions apply. Defining five specialists gives the workflow choices without requiring a visit to every desk.

![Design dependencies from submission intake through supplied manual and risk-evidence checks, conditional authority review, and a human underwriting decision](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/01-evidence-gates.svg)

This diagram describes the source-defined dependencies; it does not trace an observed run. Arrows summarize prerequisite gates, with transitive dependencies omitted. Final review requires accepted current results from every role selected for the scenario, including authority compliance when required. [Open the diagram at full size](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/01-evidence-gates.svg).

That final-review gate is built from the selected required-worker set. Before accepting completion, the application checks that the required results are accepted and that each still references the current dependency visits. Keeping track of which version a worker used matters as much as keeping track of whether it finished.

Suppose a repaired intake changes the activity description. The risk assessment based on the earlier description is now out of date, even if that worker completed successfully. The inspected guard invalidates dependent results when an upstream visit changes, so the workflow has to address the consequence of the repair. Otherwise, a reassuring set of completion flags could conceal advice about the wrong activity.

Repeat work has a boundary too: a recorded repairable defect and remaining budget are required. Asking the same specialist again can repair an answer; it won't conjure a sprinkler inspection.

### Carry the evidence into the next visit

To make that gate useful, the handoff has to carry more than "risk evidence finished." The next worker needs the accepted result, its evidence snapshot and the particular upstream visits used to produce it. The code makes those relationships explicit.

The shared `WorkflowService._visit` method in [`agent_workflows/execution.py`](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py) builds the handoff below. This is a verbatim excerpt with its surrounding method indentation removed, taken from an already-public static snapshot. It requires the surrounding application. Before reaching these lines, the workflow must select a legal role, load the scenario's dependencies and create the worker's agent and evidence gate.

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
binding = {
    "profile_id": self.case_id, "worker_id": role, "visit_id": visit_id,
    "snapshot_sha256": gate.snapshot_sha256,
    "dependency_visit_ids": list(dependencies),
}
contract = worker_contract(gate, role)
agent.default_options["response_format"] = source_result_model(
    gate.execution_schema_bytes, binding=binding, contract=contract)
upstream = [strict_json(state.current[r].packet)
            for r in definition.dependencies(role)]
```

For `risk-evidence`, the definition supplies `submission-intake` and `manual-knowledge` as dependencies. Final review uses the larger scenario-selected set described above. `start_visit` gives the worker a new visit identity and the dependency visit IDs, then the evidence layer invalidates records outside the current set. In the fixture loop, completion evidence is bound only where a fixture prerequisite is declared. That binding establishes the declared dependency; retrieving a missing inspection or certifying a manual's currentness remains outside its job.

Notice the `binding`: it ties the expected response to this worker, visit, evidence snapshot and set of dependency versions. The last two lines retrieve upstream packets from `state.current`. That is why the workflow can distinguish the findings it needs now from an earlier completed answer in its visit history. Once intake changes, the old risk-evidence packet cannot simply stand in for the current one.

The same method passes those packets and their unresolved limitations into the worker context. These are the two relevant entries; the other context fields are omitted:

```python
context = {
    "upstream": upstream,
    "inherited_unresolved": list(inherited_limitations(upstream)),
}
```

This second block shortens the actual context dictionary and leaves its two expressions unchanged. In the missing-inspection scenario, the evidence gap belongs in this handoff. In the conflicting-activity scenario, the downstream worker should receive both the conflict and its unresolved status. Silently choosing an activity description would remove the very question the referral needs to preserve.

To follow the full implementation, you need the selected underwriting definition, current state, scoped evidence sessions and worker client. Neither block is a standalone client call. When inspecting a handoff, check the response binding and downstream context, then read the answer itself. A valid response shape establishes structure, not correct insurance advice. Passing a limitation to a model also leaves us with a separate question: did the answer preserve it?

The excerpt was checked against the public snapshot and the inspected local implementation, which have identical file bytes. Its Python syntax was checked without invoking workers. Those checks support the representation of the mechanism; they don't measure its effect.

There is a version boundary here as well. The inspected source is newer than the October report, so these mechanisms cannot establish that every historical answer applied them correctly. The measurements below remain tied to their saved versions and settings.

### Advice can be complete while the submission remains unresolved

A missing inspection can lead to a useful completed deliverable: an exact evidence request with a conditional readiness statement. The document gap remains, but the underwriter now has a clear explanation of what is needed to move forward.

This works only if the required specialist results are present, current and accepted by the application's checks. A missing result or invalid packet still blocks completion, whatever the model says about being done.

The deadline scenario follows the same reasoning. A preliminary referral may help someone act today, while leaving authority to waive the rule or issue a quote with the human underwriter. Finishing the advisory work does not transfer that authority.

## What the saved routing results show

The historical report contains 25 underwriting prompt pairs, with one selected completed execution per prompt and routing arm. For the primary comparison, we use the 22 pairs marked as having matched recorded settings and exclude offline-revalidated results. None of the underwriting rows carries that offline-revalidated marker.

The three pairs with unmatched recorded settings, `l5-cyber`, `l5-fleet` and `l5-renewal`, stay out of the primary comparison. We'll include them in a separate all-pair sensitivity check below. Matching the settings makes the comparison more useful, although recovery selection, runtime changes and nonconcurrent execution remain possible confounders.

| Primary cohort: 22 matched native pairs | GPT routing | Decision-1 routing |
|---|---:|---:|
| Mean whole-workflow inference estimate | $0.48 | $0.38 |
| Mean end-to-end elapsed time | 113.22 s | 99.63 s |
| Median whole-workflow inference estimate | $0.50 | $0.39 |
| Median end-to-end elapsed time | 111.29 s | 102.80 s |
| Router share of summed workflow inference cost | 19.10% | 0.33% |

The unrounded values give the opening result: **20.85% lower** summed workflow inference cost and **12.01% lower** summed elapsed time with Decision-1 routing. The calculation compares each arm's sums, rather than averaging paired percentage changes or comparing medians. Since both arms have 22 observations, comparing their means gives the same ratios.

![Mean underwriting workflow inference costs split into GPT worker and router contributions, alongside separate mean elapsed times for both routing arms](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/02-routing-and-workflow.svg)

This figure renders the saved 22-pair cohort. Gray shows GPT workers and the colored segment shows routing. Decision-1 routing has nonzero estimated cost even though its small segment is difficult to see. The adjacent time comparison is a separate end-to-end measure; the figure is not an application capture. [Open the cost and time figure at full size](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/02-routing-and-workflow.svg).

Router-only summed inference cost is 98.61% lower in this cohort. That is a large change in a relatively small part of the bill, because the GPT workers still consume most of the inference budget. Worker cost also differs slightly between the observed arms. The whole-workflow result therefore includes those observed differences; it wasn't calculated by subtracting the router bill and holding every other call constant.

The inference estimates include recorded model calls and internal repairs within each selected completed workflow. Evaluations, replaced historical attempts, hosting, networking and human checking are excluded. Elapsed time measures the workflow's recorded wall time, which is different from summing physical model-call durations.

For reproducing the estimates, the historical rates are USD per million tokens: GPT input $4.00, cached input $0.40 and output $20.00; Decision-1 input and cached input $0.042, output $0. Cached tokens are already included in input. These operator-supplied study assumptions describe the calculation; they are neither invoices nor verified current vendor prices.

### Keep the unfavorable pairs

Decision-1 routing was both cheaper and faster in **19 of the 22** matched pairs. Before using the average to make a routing decision, look at the other three.

For `l1-fleet`, Decision-1 routing was worse on both measures: $0.38 and 101.97 seconds, versus $0.35 and 83.61 seconds for GPT routing. In `l2-cyber` and `l2-renewal`, it was cheaper but slower. Those exceptions matter if your workload resembles one of these cases more than it resembles the cohort average.

![Forty-four historical underwriting workflow runs plotted by elapsed seconds and estimated inference cost, colored by routing provider](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/03-cost-vs-time.svg)

Each point represents a whole-workflow result, giving 44 observations from 22 matched pairs. Look for the fleet counterexample alongside the overall pattern. These points do not represent repeated trials or explain why a particular route cost more. [Open the scatterplot at full size](/assets/2026/tokenomics/think-fast-insurance-underwriting-intake/03-cost-vs-time.svg).

Including all 25 selected pairs gives mean inference estimates of $0.49 for GPT routing and $0.39 for Decision-1, with mean elapsed times of 113.00 and 101.88 seconds. The corresponding ratios show 19.27% lower cost and 9.83% less time. The direction survives the broader check, although mixing unmatched settings adds no strength to a causal claim.

## What did the evaluators accept?

The original saved evaluations give us another way to inspect the answers. Their acceptance rates are encouraging for this use case, provided we keep the question they answer separate from underwriting correctness.

| Original evaluator, matched 22-pair cohort | Accepts GPT-routed answers | Accepts Decision-1-routed answers |
|---|---:|---:|
| GPT-5.6 Sol | 22/22 | 22/22 |
| Decision-1 | 21/22 | 22/22 |

The evaluators agree on 43 of the 44 same-answer judgments in this cohort. Across all 50 underwriting answers, they agree on 49, and both answers are accepted by both evaluators in 24 of 25 pairs. These counts use the original votes. Later repeat-study majorities have not been substituted.

Can we treat that agreement as underwriting acceptance? No: neither evaluator is an independent underwriter. No quality-equivalence margin was established, and the saved collection doesn't measure how much correction a reviewer would need to make. Agreement alone establishes neither correct advice nor acceptance of an applicant.

The [historical report](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/index.html), [paired CSV](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv) and [per-run CSV](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) retain the observations behind these calculations. The [bundle manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json) identifies the hosted static evidence.

## Put a reviewer at the end of the handoff

If you're considering this pattern, start your practical review with the missing-inspection and conflicting-activity cases. Ask an underwriter to trace one conclusion back to the supplied evidence, identify what remains unresolved and explain the next authorized action. Then change an upstream fact and check whether the dependent findings remain valid.

That exercise would test whether the handoff helps a person do the next part of the work. Measure review and correction time separately from inference cost. If the reviewer still has to read every document to discover what the agents assumed, use that finding to improve the packet before treating the routing reduction as a business benefit.

## What's Next

The [third article, on policy servicing](/tokenomics/2026/11/17/stop-paying-an-llm-to-route-every-request.html), follows this problem through five rounds of tests. It looks at how refining the task, tracing unnecessary assumptions through handoffs and making evaluator acceptance criteria explicit changed the work. That's the next question once we have a cheaper route: what are we asking the workers to carry along it?
