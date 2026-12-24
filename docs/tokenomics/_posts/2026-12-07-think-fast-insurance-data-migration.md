---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 7 - Reviewing a Data Migration with AI Agents"
topic: tokenomics
description: "Trace mapping, row validation and balance checks through an advisory migration review, with Python handoff code and 19 matched GPT versus Decision-1 pairs."
in_brief:
  - "Matching totals do not prove that a data migration worked. Check the field mapping first, then the records, then the balances."
  - "Using Decision-1 to choose the next step cut model cost by 18.24% across 19 matched tests, but time by only 2.32%."
  - "The agents prepare a review packet with open questions clearly marked. A person still approves the migration."
---

Decision-1 routing lowered model inference cost by **18.24% across 19 matched migration-workflow pairs**, while elapsed time fell just **2.32%**. That gives us a useful comparison when deciding how to route work in an insurance data-migration review. We'll walk through the mapping and validation work, look at a Python evidence handoff, and compare the measurements behind those two very different savings.

This is Part 7 of [Maximizing AI in Insurance Workflows](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html). [Part 6](/tokenomics/2026/11/29/think-fast-insurance-software-incident.html) followed a software-incident handoff. Here we'll follow a review packet for moving policy data from a legacy system into a target system. GPT workers prepare the packet in both lanes; the comparison changes the router that chooses their next task.

## What would you want before approving the migration?

Imagine reviewing a dry run. The source and target totals agree, so the migration looks encouraging. Then someone asks whether the records belong to the same policies, or whether the target filled a missing effective date with a default.

You'll want to answer those questions before the cutover meeting because a matching total doesn't tell you which policy owns a balance. An attractive summary is unlikely to improve the meeting once someone opens the exceptions spreadsheet (the spreadsheet tends to win).

The migration workflow in Think Fast separates that work into specialists. Its useful output is a source-to-target mapping, reconciliation findings and an exception packet that a technical migration owner can inspect. You could use that packet to bring unresolved evidence into one review, so less of the meeting is spent assembling material. Whether it actually reduces your review effort remains a business question; the experiment measured inference spending and execution time.

The supplied scenarios are synthetic advisory exercises. They don't move data or test a production rollback, and a completed packet leaves authorization with a human.

## Mapping before rows, rows before balances

The five workers have different questions to answer:

| Worker | What it contributes to the review |
|---|---|
| `migration-intake` | Defines the supplied slice, required work and evidence gaps. |
| `schema-mapping` | Explains field and enum mappings without inventing missing defaults. |
| `row-validation` | Checks identity preservation, required fields and explicit duplicates. |
| `balance-reconciliation` | Uses registered calculation tools to reconcile supported counts and amounts. |
| `migration-review` | Brings the current findings and unresolved exceptions into the final packet. |

The dependencies are what make this division useful. Row validation needs the mapping because it has to know what a valid target row means, while reconciliation needs the row findings to establish which records belong in the calculation. As we follow those findings downstream, review waits for accepted current results from all four preceding workers.

<a href="/assets/2026/tokenomics/think-fast-insurance-data-migration/01-migration-workflow.svg"><img src="/assets/2026/tokenomics/think-fast-insurance-data-migration/01-migration-workflow.svg" alt="Five migration workers in prerequisite order, ending at a separate human migration owner. Balance reconciliation requires current intake, mapping and row-validation results." /></a>

*Source-derived workflow design. Read the prerequisite labels as accumulating dependencies; the arrows aren't a trace of a measured run. The human handoff remains outside the agent workflow. Open the diagram to zoom in on smaller screens.*

For example, the supplied identity scenario maps `policy_ref` to `policy_id` and preserves the three distinct references A, B and C. Other variants ask about enum conversion or a missing date. An absent mapping stays unresolved; the worker can't quietly make up a target value because the schema would prefer one.

Notice the word *current* in the diagram. If the mapping is repaired, a row-validation result based on the old mapping can no longer support the review. The workflow retains visit identities so it can invalidate those dependent results. Repairs consume the same bounded execution allowance, which means a late correction can leave the packet incomplete.

## One duplicate, two different totals

Let's use the public `l1-duplicate` scenario to see why the order matters. The source contains A=100, B=200 and B-copy=200 units. The evidence explicitly identifies B-copy as a copy of B. The target contains A=100 and B=200.

| View of the supplied slice | Records | Total in units | Meaning |
|---|---:|---:|---|
| Raw source | 3 | 500 | Includes the explicitly identified copy. |
| Source after that copy is excluded | 2 | 300 | A and B are the two unique records. |
| Supplied target | 2 | 300 | Agrees with the unique source slice. |

Notice how the explicit duplicate explains the raw three-to-two difference. We can reconcile the supplied unique records at 300 units while retaining the original exception and its reason.

Could we reach the same conclusion just because two amounts are equal? No. The explicit copy relationship does the work here, so removing that evidence also removes our justification for excluding the row.

There's another limit to keep in view. This small example supports the supplied slice, including its identity evidence. It leaves questions about a real target's completeness, other fields and rollback readiness for the migration owner. The [public scenario packet](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/insurance-data-migration-01.json) includes the task and review criteria if you'd like to inspect them. Open the first answer's `packet.task`, then compare its evidence with the required outputs.

Here's that duplicate case in the current application. Both lanes complete the five-worker sequence and produce a packet that explains the 300-unit reconciliation while preserving the questions a human still needs to answer.

<details>
<summary>Inspect the completed application flow</summary>
<p><a href="/assets/2026/tokenomics/think-fast-insurance-data-migration/07-migration-completed-flow.png"><img src="/assets/2026/tokenomics/think-fast-insurance-data-migration/07-migration-completed-flow.png" width="1370" height="1900" alt="Think Fast shows all five migration workers completed in both lanes, followed by complete business terminals and final reconciliation summaries." /></a></p>
<p><em>Read down each lane from intake to review. The unresolved counts retain missing production evidence; neither lane failed. Open the screenshot at full size to read the individual visits.</em></p>
</details>

<a href="/assets/2026/tokenomics/think-fast-insurance-data-migration/08-migration-cost-timing.png"><img src="/assets/2026/tokenomics/think-fast-insurance-data-migration/08-migration-cost-timing.png" width="1370" height="374" alt="Completed illustrative comparison: GPT routing costs an estimated $0.68 and takes 197.915 seconds; Decision-1 routing costs an estimated $0.57 and takes 195.341 seconds." /></a>

*Notice the final elapsed times: 197.915 seconds with GPT routing and 195.341 with Decision-1. The $0.68/$0.57 inference estimates use the application's supplied manual price card: GPT $4.00/$0.40/$20.00 for input/cached input/output per million tokens, and Decision-1 4.2 cents/$0.00 for input/output. These are scenario assumptions because live GPT retail tiers are unresolved. Both screenshots show December 9, 2026 run `48dd9abe2e4d461380ee8a2b5dfa1509`, an illustration separate from the October benchmark below. Open the results image for the original display precision.*

## How the row evidence reaches the next worker

The current implementation uses registered, immutable fixtures for its calculation tools. The worker chooses among tools it has been given; it can't send arbitrary amounts or a database query to make the answer come out neatly. In the duplicate variant, balance calculation depends on the earlier duplicate check.

Here's the relevant handoff excerpt from [`NativeDomainExecution._visit`](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py). It sits inside the shared worker runner, after the workflow has selected a legal role:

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

The runner starts a visit and invalidates evidence that no longer belongs to the current set of results. It then looks through the selected worker's prerequisites and binds the required fixture-completion evidence into its tool session. Only then are those tools attached to the worker.

For this migration, that lets the balance specialist carry forward the evidence that supports the duplicate exclusion. The surrounding gate and calculation code still have to enforce the rule; the excerpt shows where the upstream receipt enters the next session. When inspecting a repair, follow the visit IDs and prerequisite receipts as well as the prose in the packet.

To reuse the pattern, you'll need an explicit dependency definition, registered fixtures and a validator that checks their completion evidence. Giving a prompt the instruction "check duplicates first" leaves much more to interpretation. The current source explains this mechanism; it isn't a claim that today's implementation revision produced the historical results below.

## What the routing comparison actually changes

The experiment compares GPT-5.6 Sol routing with Microsoft Decision-1 routing, while keeping GPT-5.6 Sol as the business-worker model. Each router has the same seven choices: the five workers, `complete` and `error`. Application checks reject an illegal choice and end that lane in error.

The design allows five distinct worker visits and up to two repair visits. Including the terminal choice, the maximum is eight routing occurrences and seven worker invocations per lane. Those counts describe the allowance; they aren't a claim that each execution uses it all.

For the primary comparison, the saved October 29, 2026 report contains **19 migration pairs with matched recorded settings and native execution**. Each pair has one execution per prompt and routing lane, giving 38 answers. Six other migration pairs have unmatched recorded settings and are excluded from this primary view. None of the 25 selected migration pairs was offline-revalidated.

The price card is also part of the experiment. Per million tokens, it assumes GPT input at $4.00, cached input at $0.40 and output at $20.00. Decision input is 4.2 cents and output is $0.00. These are frozen study assumptions, not a current vendor quote.

## A much cheaper router, a modest workflow change

| Mean per lane, 19 matched pairs | GPT routing | Decision-1 routing |
|---|---:|---:|
| Model inference cost | $0.69 | $0.57 |
| Workflow wall time (seconds) | 197.01 | 192.43 |
| Router inference cost | 12.5 cents | 0.2 cents |
| Worker inference cost | $0.57 | $0.57 |

Across the cohort, total inference cost falls from **$13.20 to $10.79**, an **18.24%** reduction calculated before rounding. Router cost falls **98.69%**, while worker spending changes by less than 1%. The small Decision router cost is real even though a dollar display would round its mean to $0.00.

<a href="/assets/2026/tokenomics/think-fast-insurance-data-migration/02-inference-cost.svg"><img src="/assets/2026/tokenomics/think-fast-insurance-data-migration/02-inference-cost.svg" alt="Mean migration lane inference cost falls from $0.69 with GPT routing to $0.57 with Decision-1. Worker cost is nearly unchanged; the router portion falls from 12.5 to 0.2 cents." /></a>

*Compare the colored router segments with the gray worker segments. The figure uses the 19 matched pairs and the study price card; displayed components are rounded. Open the figure for a larger view.*

Look at how little the gray worker segment changes. We have a plausible place to investigate inference savings if the workers still need a general-purpose model, but applying the router's percentage to the whole process would overstate the result.

Elapsed time tells a less tidy story. Decision-1 is faster in 13 of the 19 matched pairs and slower in six. Summed workflow wall time is only **2.32% lower**, equivalent to about 4.58 seconds per lane on average.

<a href="/assets/2026/tokenomics/think-fast-insurance-data-migration/03-elapsed-pairs.svg"><img src="/assets/2026/tokenomics/think-fast-insurance-data-migration/03-elapsed-pairs.svg" alt="Paired wall times for all 19 matched migration prompts. Decision-1 is faster in 13 and slower in six; the highlighted l4-identity case rises from about 210 to 282 seconds." /></a>

*Compare endpoints within each prompt row. The highlighted `l4-identity` pair is cheaper with Decision-1 but substantially slower. Wall time is measured across the workflow, separately from summed model-call time. Open the figure to inspect the prompt labels.*

In that `l4-identity` case, GPT routing costs **$0.72** and takes **210.08 seconds**. Decision-1 routing costs **$0.64** and takes **282.18 seconds**. The report establishes the difference, but it doesn't isolate its cause.

The broader sensitivity check is worth keeping beside the headline. Across **all 25 pairs**, including the six with unmatched settings, inference cost is **16.24% lower** and elapsed time is **0.71% higher** with Decision-1. That's a different comparison, and it removes any basis for a blanket faster-workflow claim.

These percentages use `100 * (1 - sum(Decision) / sum(GPT))`, calculated from the original values. They are ratios of cohort totals, rather than averages of per-prompt percentages.

## Do the reviewers accept the packets?

Two model evaluators judge the answers separately. Here are their original acceptance votes for the same 19 primary pairs:

| Evaluator | GPT-routed answers accepted | Decision-routed answers accepted |
|---|---:|---:|
| GPT-5.6 Sol | 17 / 19 | 19 / 19 |
| Decision-1 | 14 / 19 | 14 / 19 |

Both evaluators accept both answers in **11 of the 19 pairs**. All four votes are present for each primary pair.

There's useful disagreement here. The GPT evaluator accepts more Decision-routed answers, while the Decision evaluator's acceptance count stays flat. We can't infer migration correctness or equivalent quality from those votes because independent correctness labels and a predefined quality-equivalence margin are absent.

For your own review, the unresolved exceptions and the calculations still need inspection. An acceptable advisory packet can explain a missing fact; it can't turn that gap into a verified finding.

There are practical limits to the cost and time comparison too. Each prompt/lane has one execution, and the report notes selected recoveries, runtime changes and nonconcurrent execution as possible confounders. Matched recorded settings don't remove them. Costs cover inference in the selected workflows, including their internal attempts; evaluator calls, replaced workflows, hosting, network and human checking sit outside these figures.

You can use the measurements to screen a routing alternative for a similar workflow. A production decision still needs repeated trials, independent answer checking and your actual operating costs.

## What you can take into a migration review

Start with one supplied slice and ask whether you can follow a finding from its source mapping through the row check to the calculation and final packet. In the duplicate example, you can explain exactly why three raw rows become two unique records and why the total is 300 units.

Then change something upstream. Does the review preserve the exception, or does it keep an old successful result after its supporting evidence has changed? That dependency behavior is a useful acceptance check before you spend much time tuning router cost.

The measurements make Decision-1 routing worth examining here because the worker spending stays nearly unchanged while routing becomes cheaper. You still have the migration owner's harder job of deciding whether the evidence is sufficient to move the actual data.

## References

- [Think Fast series introduction](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html) and [Part 6: software-incident review](/tokenomics/2026/11/29/think-fast-insurance-software-incident.html).
- [Saved workflow pairs](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv). Filter `case_id` to `insurance-data-migration`, then require `matched_recorded_settings=True` and `offline_revalidated=False` for the primary 19 pairs.
- [Per-lane workflow records](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [report summary, price card and limitations](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json).
- [Public migration task, evidence and review packet](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/insurance-data-migration-01.json).
- [Shared worker execution source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py) and [public export manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json).

## What's Next

The next workflow in this series concerns reinsurance risk research. There, we can follow how a source-supported finding reaches a review packet when retrieval and interpretation are separate jobs.
