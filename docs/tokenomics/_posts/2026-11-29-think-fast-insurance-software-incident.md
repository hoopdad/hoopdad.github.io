---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 6 - Investigating Core-System Incidents with AI Agents"
topic: tokenomics
description: "Compare GPT and Decision-1 routing for an evidence-linked incident handoff, with prerequisite-bound Python code and nine matched historical pairs."
in_brief:
  - "Agents can collect the evidence about a system failure and suggest a safe next check. A person decides what to do."
  - "Using Decision-1 to choose the next step cut model cost by 15.52% and time by 4.77%, but on only nine matched tests."
  - "Cheaper was not always better. In one timeout case, the answer took longer and both AI judges rejected it."
---

Across nine hypothetical incident scenarios, Decision-1 routing used **15.52% less model inference spending** and **4.77% less elapsed time** than GPT routing with the same exact prompt. This experiment tests a workflow for gathering information and diagnostics for technical support investigating an insurance core-system integration incident. We'll walk through the specialist workflow, its Python evidence handoff and the measured comparison, including a timeout case where cheaper routing produced a slower answer.

This is Part 6 of **Maximizing AI in Insurance Workflows**, following the question introduced in [claims preparation](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html): can a decision model choose the next agent while GPT workers do the analysis? In the historical comparison, both lanes use GPT-5.6 Sol workers. One uses GPT-5.6 Sol to route; the other uses the original Microsoft Decision-1. The diagrams below explain the design and saved results. They describe a synthetic advisory exercise, with the operator retaining authority over actual systems.

## Investigating an integration incident

A core-system integration fails, and we start with some basics. Was the information missing something when it was sent to the system, or in the wrong format? Did the system complete the requested action, but the sending application never receive confirmation? Do the conflicting log entries describe the same attempt, or was the request sent more than once?

An architect or technical manager needs enough evidence to decide what to investigate next and explain the risk of a proposed change. Summarizing the log is a useful start. The harder work is connecting that symptom to the integration rule and proposing a verification test that the operator can perform safely.

The workflow is intended to reduce the effort of assembling an incident packet and provide something concrete for a technical review. The benefit depends partly on how much checking that packet still needs. This experiment measures model spending and elapsed time, so we would need operational measurements to assess the effect on incident resolution, operator effort and cash savings.

The synthetic scenarios cover a field-name mismatch, an ambiguous payment response, out-of-order events, a read-only authorization failure and timeout alignment. They become harder by adding evidence and operational complications. We should expect different investigations, rather than five versions of "please summarize this error."

## Five specialists, one operator handoff

The registered routing IDs describe the division of work:

| Worker | What it contributes |
|---|---|
| `incident-intake` | Scope the supplied symptom, operation and evidence limitations. |
| `log-diagnosis` | Separate observations from hypotheses and preserve alternative explanations. |
| `integration-contract` | Check the supplied requirement against the registered immutable fixture. |
| `mitigation-plan` | Propose bounded verification and a reversible plan with stop conditions. |
| `operator-review` | Assemble the evidence-linked packet for a human, preserving unresolved items. |

All five are required in the incident scenarios. Diagnosis uses the intake result. Contract review uses both; mitigation uses all three earlier results. Before operator review can proceed, an additional gate requires accepted, current results from every other required worker. This ensures the review includes the diagnosis and proposed mitigation as well as the initial symptom.

<img src="/assets/2026/tokenomics/think-fast-insurance-software-incident/01-incident-workflow.svg" alt="Incident advisory design: intake, diagnosis, contract review and mitigation feed an operator review requiring all current results; a human retains action authority.">

The arrows show the main sequence. The labels include the earlier dependencies that a simple chain can hide. This is a source-derived design view, not a trace of one executed comparison. If a repair revises an upstream visit, dependent outputs using its old visit ID become stale and must be repaired within the remaining budget.

Each lane permits five first worker visits and at most two repair visits. Eight routing occurrences include the terminal choice, so a full budget means seven worker calls plus eight router calls, or at most 15 logical model invocations. Tool calls are counted separately. The router has seven unchanged options: the five workers, `complete` and `error`. The application rejects an illegal choice; it does not quietly select a different worker or fall back to GPT.

### Binding the handoff to the evidence it actually used

The important wiring is in `NativeDomainExecution._visit`, in the [public shared execution snapshot](https://github.com/hoopdad/hoopdad.github.io/blob/159676554b6a1a7a14a4b6803db760b6a78632fd/docs/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py#L389-L415). The incident definition supplies the role prerequisites, the selected scenario supplies the frozen evidence, and the state tracks accepted visits.

Here's a code snippet to show you.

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

Notice the two handoffs. Registered completion evidence is bound into the worker's tool session, while accepted upstream packets become its reasoning context. The result schema carries the snapshot and actual dependency visit IDs. For operator review, those dependencies cover the four other required incident workers, so the packet has to refer to the versions it actually reviewed.

Suppose a repair changes the diagnosis. Reusing the old mitigation packet would save a call, but now the operator could receive a plan based on an explanation the workflow has discarded. The visit IDs give the application a way to detect that stale dependency. A confident completion message from a worker would be a poor substitute.

The router choice is also checked with `state.legal(choice)` before dispatch. These application-owned checks enforce the execution rules; assessing the diagnosis requires separate answer evaluation. The excerpt was checked against the public snapshot and the inspected incident dependency contract, without executing it or recreating the historical timings.

## Investigating a timeout

Take `l1-timeout`. The supplied synthetic symptom is a ten-second timeout against an upstream read-only operation taking twelve seconds. That supports a timing mismatch as a hypothesis, without the benefit of details about the network device or API, or verification of the current service state.

The useful packet should explain the mismatch, propose one bounded read-only verification test and preserve the approval and stop conditions. A proposal to expose a public endpoint would change the security boundary without answering the timing question.

Can the workflow finish while the operator still has work to do, and still be valuable? Yes. Completion here means the packet adequately addresses the requested diagnosis and includes a verification proposal. The operator still needs to approve and perform the test before considering a production change. The expert - the person - needs to agree with it.

### A schema-mismatch handoff in the application

The application screenshots show another incident scenario, `l1-schema`. A synthetic fixture sends `claimId`, while the claims API contract requires `claim_id`, producing a 422 validation error. The request asks for a diagnosis and a contract test before any integration change.

This retained comparison uses GPT-5.6 Sol and original Decision-1 routing, with **GPT-4.1 workers in both lanes**. The October measurements below use GPT-5.6 Sol workers, so these views illustrate the application rather than reproduce that benchmark.

[![Completed incident routing traces for GPT-5.6 Sol and Decision-1, both using GPT-4.1 workers; five specialists run before the terminal routing choice.](/assets/2026/tokenomics/think-fast-insurance-software-incident/06-incident-observed-flow.png)](/assets/2026/tokenomics/think-fast-insurance-software-incident/06-incident-observed-flow.png)

Retained run `cceb52e91f094b1abbba852aa0e3143f`, captured November 29, 2026. Both lanes visit the five specialists and finish on the sixth routing choice. The left trace retains six unresolved items at operator review. No new comparison was submitted for these screenshots.

[![The two completed schema-mismatch advisory packets, with synthetic fact references, contract-test proposals and human approval conditions.](/assets/2026/tokenomics/think-fast-insurance-software-incident/05-incident-operator-review.png)](/assets/2026/tokenomics/think-fast-insurance-software-incident/05-incident-operator-review.png)

The same run's final packets appear above, GPT-routed on the left and Decision-routed on the right. Notice the fact references and the proposed verification test. Both packets keep consequential changes under human approval; completing the handoff still leaves the operator with evidence to check. Open either image for the full-size view.

## What the nine matched pairs show

The measurements come from the saved **October 29, 2026** report, `analysis-h2-r6-wus3-20261029-v2`. Its incident selection contains 25 pairs, but only nine have matched recorded settings and native completion without subsequent offline revalidation. The headline and figures use those nine, with one repetition per scenario.

The primary comparison excludes sixteen pairs: fifteen were offline-revalidated and one additional native pair had unmatched settings. Two of the offline-revalidated pairs also had unmatched settings. With five authorization scenarios among the nine matched pairs, the findings apply to this small test cohort rather than a representative mix of production incidents.

| Mean per lane, nine matched native pairs | GPT routing | Decision-1 routing |
|---|---:|---:|
| Whole-workflow inference cost | $0.72 | $0.61 |
| Worker inference cost | $0.60 | $0.61 |
| Router inference cost, rounded to cents | $0.12 | $0.00 |
| Whole-workflow elapsed time | 179.75 s | 171.17 s |

The Decision router's mean cost rounds to $0.00 in the table; expressed in cents, it is about 0.2 cents per run. The frozen study rates per million tokens are GPT input $4.00, cached input $0.40 and output $20.00; Decision-1 input 4.2 cents and output $0.00. These are historical pricing assumptions.

<img src="/assets/2026/tokenomics/think-fast-insurance-software-incident/02-inference-cost.svg" alt="Nine matched incident pairs: mean total cost is $0.72 for GPT routing and $0.61 for Decision routing; worker cost remains about sixty cents in each lane.">

Cheaper routing saves costs, but only a portion of the overall cost. Router inference cost falls 98.60%, while whole-workflow cost falls 15.52%. Worker spending rises 1.15%, because routing and repairs can change how much work the same worker models perform.

The lane totals are $6.52 for GPT routing and $5.51 for Decision-1 routing, rounded here to cents. The reduction uses their unrounded values, retained in the supporting calculations, with `100 * (1 - Decision / GPT)`. The elapsed reduction uses the same formula on summed workflow wall time. Inference totals include recorded internal failed calls and repairs within the selected workflows. They cover those workflows' model calls only, excluding replaced workflows and the costs of evaluation, infrastructure and human checking.

<img src="/assets/2026/tokenomics/think-fast-insurance-software-incident/03-elapsed-pairs.svg" alt="Elapsed time for all nine matched incident pairs, with Decision routing slower for l1-schema and l1-timeout and faster for the other seven.">

Seven pairs have lower cost and elapsed time with Decision routing. Two are slower: `l1-schema` and `l1-timeout`. The timeout pair takes 99.15 seconds with GPT routing and 116.96 with Decision routing, despite nearly identical costs that round to $0.57 per lane. In this case, lower inference cost was accompanied by a longer wait for the handoff.

As a sensitivity view, all 25 selected pairs show 14.26% lower inference cost and 5.50% lower recorded elapsed time, with mean costs of $0.82 and $0.70. This broader view combines native and offline-revalidated records, using the originally recorded timings. With one repetition per scenario, neither view supplies an uncertainty interval.

## Evaluating the answers

Each answer has separate GPT-5.6 Sol and Decision-1 accept/reject judgments. All four votes are present for each primary pair.

<img src="/assets/2026/tokenomics/think-fast-insurance-software-incident/04-evaluator-votes.svg" alt="On nine incident pairs, GPT evaluator accepts six GPT-lane and seven Decision-lane answers; Decision evaluator accepts six answers in each lane.">

Both evaluators accept both answers in five of the nine pairs. For `l1-timeout`, both accept the GPT-routed answer and reject the Decision-routed answer. We would need to inspect the answers against the scenario evidence to understand those rejections and assess the evaluators' judgments.

We would need independent scenario labels and a prespecified quality-equivalence margin to claim preserved quality. A production evaluation would also count the operator's checking and rework time. A saving of eleven cents in inference could be overwhelmed by a packet that takes longer to untangle.

## What to try in an incident workflow

Start with one bounded incident class and define what the operator needs before acting. Make the evidence dependencies explicit, including the requirement that review uses current results. Then compare routing while keeping worker models, evidence and completion rules fixed.

Decision-1 looks worth testing for that routing job. The nine pairs show an inference-cost saving, a smaller elapsed-time saving and a slower timeout result that both evaluators rejected. Before adopting it, have someone review the packets against the scenario evidence and measure their checking time. That would help establish whether the model savings are accompanied by a useful reduction in operator effort.

## What's Next

Data migration raises a related question: how should a review preserve conflicting source-of-truth evidence before anyone accepts a reconciliation? That is the next workflow to examine.

## References

- [Series introduction: claims preparation](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html).
- [Historical incident and other workflow pairs](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflow-pairs.csv), [per-workflow records](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/workflows.csv) and [frozen report assumptions](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/summary.json).
- [Public source bundle manifest](/assets/2026/tokenomics/think-fast-tests/bundle-manifest.json) and [shared execution snapshot](https://github.com/hoopdad/hoopdad.github.io/blob/159676554b6a1a7a14a4b6803db760b6a78632fd/docs/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/execution.py).
- [Published incident evidence and disagreement packet](/assets/2026/tokenomics/think-fast-tests/assets/analysis/evaluator-disagreements/h2-r6-wus3-20261029-v1/packets/insurance-software-incident-01.json). This retains synthetic source requirements and answers; it is evidence for inspection, not an instruction to operate a system.
