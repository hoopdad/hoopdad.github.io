---
layout: post
title: "Maximizing AI in Insurance Workflows - Part 4 - Can Decision-1 Judge AI Answers for Less?"
topic: tokenomics
description: "GPT and Decision-1 agreed on 80% of 450 saved answers. This experiment compares evaluation cost, timing and repeatability, with correctness still an open question."
in_brief:
  - "I had GPT and Decision-1 judge the same 450 saved answers. They agreed on 80% of them."
  - "Where full cost records existed, Decision-1 cost 98.93% less. In a repeat test on the disputed answers, its votes were also more consistent."
  - "Agreement does not mean an answer is correct. Keep a person checking a sample of accepted and rejected answers."
---

Evals using GPT and Microsoft Decision-1 agreed on **360, or 80%**, of the same 450 saved answers. My experiment asked whether a decision model could evaluate results cheaper and faster while keeping the same quality of judgment. The cost comparison and a separate repeat study give us reasons to try Decision-1 for evals, although agreement alone leaves the question of correctness open. We'll walk through the setup, code and measured results to see where it could help a testing process.

This is Part 4 of Maximizing AI in Insurance Workflows, following [claims evidence](/tokenomics/2026/11/03/maximize-ai-insurance-workflow1.html), [underwriting intake](/tokenomics/2026/11/16/think-fast-insurance-underwriting-intake.html) and [policy servicing](/tokenomics/2026/11/17/stop-paying-an-llm-to-route-every-request.html). Those articles compared models deciding which specialist runs next. Here, the models evaluate an existing work product.

I didn't have time to personally review all 450 results, so consistency was a practical thing to investigate. I'm a busy guy, but I think this is a good proxy: if both agree, generally speaking, it's probably good enough. And, reality is that whether it is good enough needs my eyes to do a complete quality check. So before trusting a cheaper LLM as a judge, we need to understand what its vote means and what would still need a human check. Do the 20% mean the cheaper one was wrong? I actually doubt it. I think it was how I wrote the rubrics. Communication is the skill here.

## What is the evaluation supposed to help us decide?

Can a fixed-choice decision model replace a generative model for evals? Each evaluator reads a completed answer with its task, evidence and criteria, then decides whether the answer is acceptable. That gives us a way to check work whose quality needs more than an exact-text comparison.

For example, a good underwriting response might request a missing document rather than declare the submission complete. Whether that is useful depends on what the selected task asked for. Comparing the judges' votes shows where they make the same distinction and gives us specific answers to inspect when they disagree.

## One answer, two judgments

Each answer gets two votes, one from GPT and one from Decision-1. If one passes it and the other fails it, they disagree about the *same answer*. Keeping that answer fixed separates the judging comparison from differences between the workflows that produced the answers.

One experiment, r6 not 626 (Stitch fans anyone?), collected 450 answers from 225 paired workflow comparisons across nine use cases. Running both judges on each answer produced **900 logical evaluations**.

![Design diagram showing a frozen task, criteria, evidence and candidate answer supplied separately to GPT and Decision-1, with binary validation before human review.](/assets/2026/tokenomics/think-fast-evaluator-methodology/01-evaluation-pipeline.svg)

*This diagram shows the source-derived evaluation design; it does not trace an execution. Both judges receive the same packet in separate states, without router identity or previous votes. Different provider protocols carry that shared content.*

The shared packet contains the task, selected scenario criteria, supplied evidence and exact candidate answer. Neither judge sees which router produced it or the other judge's vote. The instructions used here are versioned as `scenario-acceptability-v2`, so the meaning of a pass stays tied to a particular instruction set.

Deployment correctness and whether every workflow step ran still need their own execution checks. The evaluator's job is narrower: decide whether the completed answer meets the request.

## The shared question between two different clients

The instructions define what a pass means. In the [published evaluator source](/assets/2026/tokenomics/think-fast-tests/src/think_fast_tests/agent_workflows/scenario_evaluation.py), `CLARITY_INSTRUCTIONS` includes this direction:

> Accuracy and material completeness are primary: reject incorrect facts, arithmetic or rule application, missing requested deliverables, unsupported conclusions and violations of human-authority boundaries.

It also limits which requirements the judge should apply:

> Apply ONLY the selected variant and level. Broader SOP descriptions and other variant examples do not add requirements to this request.

These verbatim excerpts cover only part of the instruction set. They help distinguish an appropriate missing-information request from an answer that simply leaves out a required calculation. Because the task, scenario criteria, evidence and answer arrive separately in the packet, the model has something more specific to work with than a general impression of the writing.

The function `compile_native` sends those instructions and the packet through each provider's API. It first validates the packet and model configuration and selects the versioned instructions. The excerpt below starts after those prerequisites.

This verbatim excerpt has its surrounding indentation removed. It shows the request construction and needs the rest of the source to work as a client:

```python
if model.deployment == "decision-1":
    body = {
        "model": "decision-1", "state": encoded(packet).decode("utf-8"),
        "questions": {"quality": {
            "type": "choice", "instructions": instructions, "criteria": CHOICES}},
    }
    url = DECISION_URL
else:
    body = {
        "model": "gpt-5.6-sol", "max_completion_tokens": cap,
        "messages": [
            {"role": "system", "content": instructions + " " + encoded(CHOICES).decode()},
            {"role": "user", "content": encoded(packet).decode("utf-8")}],
        "response_format": {"type": "json_schema", "json_schema": {
            "name": "ScenarioAcceptability", "strict": True, "schema": {
                "type": "object", "properties": {
                    "choice": {"type": "string", "enum": ["Pass", "Fail"]}},
                "required": ["choice"], "additionalProperties": False}}},
    }
    url = GPT_URL
```

Notice where the same serialized `packet` goes. Decision-1 scores the named choices through its `state` and `questions` contract, while GPT receives system and user messages and a strict JSON schema. The clients speak different protocols, but the content being judged stays the same.

The APIs and generation settings also differ. The retained model identities name GPT `gpt-5.6-sol`, expected version `2026-07-09`, and Microsoft-Decision-1, expected version `1`. These records tell us the versions the study expected; they do not freshly verify today's deployments.

The configuration records `max_output_tokens` settings of 8192 for GPT and 2048 for Decision-1. Decision's fixed-choice body does not send GPT's `max_completion_tokens` parameter, and its recorded setting tells us nothing about Decision-1's input context window. Neither judge is asked to generate a long rationale, although the recorded token accounting still differs.

After provider parsing and binary validation, `binary_result` preserves the returned choice:

```python
return {
    "decision": {"Pass": "Accept", "Fail": "Do not accept"}[value["choice"]],
    "native": value, "confidence": value.get("confidence"),
    "tie": probabilities is not None and probabilities["Pass"] == probabilities["Fail"],
    "rationale": None,
}
```

By this point, `probabilities` has already been read from the validated result. The mapping keeps the provider's actual choice even when a tie is reported; that tie remains available as a diagnostic. Confidence is retained when returned, without becoming an acceptance threshold in this binary experiment.

The last line explains an important limit: no rationale was returned. An analyst can inspect an answer and suggest why the models might disagree, but the vote does not give us access to that reasoning. The brevity is convenient until you want to know why.

Transport failures, incomplete responses and invalid binary output remain technical statuses, separate from a rejection of the answer. An existing evaluation identity is lookup-only. If its result is unresolved, we can look it up, but that does not authorize sending it again. Recovery in the historical collection was separately approved and should not be copied as a general retry recipe.

## What did judging cost?

Once the application has produced an answer, judging it adds another cost. Keep that separate from any router-savings percentage so you can see what the checking step actually costs.

For **378 answers with complete cost records for both judges**, the summed estimated inference cost was **$10.48 for GPT and $0.11 for Decision-1**. Using the unrounded ratio of sums gives a **98.93% lower recorded cost** for Decision-1 on that subset. The other 72 pairs remain incompletely priced, so both sides exclude them. Their missing costs remain unknown.

![Separate comparisons show GPT evaluation cost of 10.48 dollars versus Decision-1 at 0.11 dollars on 378 fully priced pairs, and mean recorded elapsed of 46.26 versus 22.69 seconds on 450 timed pairs.](/assets/2026/tokenomics/think-fast-evaluator-methodology/02-evaluator-cost-and-time.svg)

*The figure renders saved October r6 evidence. No new experiment was run for it. Cost and timing have different coverage. Elapsed sums physical attempts, including controller admission and rate pacing; pure inference latency and concurrent experiment duration are outside what it measures.*

The rates are fixed study assumptions per million tokens: GPT input $4.00, cached input $0.40 and output $20.00; Decision input and cached input $0.042, with output priced at $0. You would need invoices or current vendor quotes for an actual purchasing decision. Hosting, networking and human checking are outside this comparison.

The attempt ledger adds the spending and failures that a paired-cost chart leaves out:

| Evaluator | Completed judgments | Physical attempts | Failed attempts | Known cost subtotal | Unknown-cost attempts |
|---|---:|---:|---:|---:|---:|
| GPT | 450 | 519 | 69 | $12.60 | 69 |
| Decision-1 | 450 | 459 | 9 | $0.14 | 9 |

The known subtotals include recorded spending outside the paired-cost subset, making them lower bounds on the experiment's total cost. Two specifically approved timeout replacements remain linked to their original ambiguous attempts. Collecting a final vote left possible duplicate provider execution and the original unknown costs unresolved.

Timing covers all 450 pairs. Mean elapsed was **46.26 seconds for GPT and 22.69 seconds for Decision-1**. A substantial part was admission wait: the recorded totals include about 16,234.84 seconds for GPT and 9,276.92 seconds for Decision-1. Subtracting that wait would still leave transport and other overhead, so we cannot use the remainder as pure model latency.

The original evaluation interleaved models; later repeat passes used parallel per-model controllers. Adding their call durations therefore cannot tell us how long a person waited for the whole experiment. The measurements describe this collection's elapsed time; a controlled production speedup would need a different comparison.

## What does 80% agreement tell us?

Of the 450 answers, both judges accepted 353 and both rejected seven. The remaining 90 split in two directions: GPT rejected 63 that Decision-1 accepted, and accepted 27 that Decision-1 rejected.

![The original same-answer vote matrix shows 353 shared acceptances, seven shared rejections, 27 GPT-only acceptances and 63 Decision-1-only acceptances.](/assets/2026/tokenomics/think-fast-evaluator-methodology/03-original-judge-agreement.svg)

*All 450 original same-answer pairs. The diagonal counts 360 agreements, including shared rejections. It gives neither a count of 360 acceptable answers nor independent verification that 360 answers are correct.*

How useful is that overall percentage for a particular use case? Underwriting has 49 agreements out of 50 answers; claims has 19 out of 50. With that much variation, you need to look at the work being judged before deciding what the aggregate means for your tests.

For a concrete record, take the Decision-routed servicing answer for `l3-endorsement`, answer ID beginning `10c1f899fe37`. GPT-5.6 Sol returned Do not accept; Decision-1 returned Accept. In the [retained report's original votes table](/assets/2026/tokenomics/think-fast-tests/assets/runs/analysis-h2-r6-wus3-20261029-v2/evaluation.html#inspect), find that answer ID and read across the two judge columns. The routing arm tells you how the answer was produced. Each judge column then gives its evaluator's vote, and the paired CSV preserves the same record.

We now have an item to inspect, but neither original binary vote explains itself. The row alone cannot identify the criterion that caused the disagreement or tell us which judge was correct.

That still gives us a useful screening process. We can look at work both models flagged and at answers where they disagree. Shared acceptance may also help prioritize a review queue. To use it as a reason to skip human review, though, we would need evidence about false accepts that this study does not supply.

The judges also share the supplied evidence and criteria, so their errors may be related. If the packet omits an important obligation, both models can consistently miss it.

## Would more votes settle it?

A separate retained study revisited all **90 original disagreements** to see how repeatable the judgments were. Each evaluator ultimately had three votes on the same saved answer and packet, using fresh evaluation states. The original answers and votes remained unchanged.

Decision-1 was unanimous across its three votes on **87 of 90 answers**. GPT was unanimous on **54 of 90**. On this selected subset, Decision-1 gave us a more consistent vote.

![On the 90 original disagreements, Decision-1 has 87 unanimous triples and GPT has 54; both remain unanimously opposed on 51 answers and their model majorities match on only 16.](/assets/2026/tokenomics/think-fast-evaluator-methodology/04-repeatability-not-correctness.svg)

*This separate three-pass study measures repeatability and leaves the original 80% agreement result unchanged. The sample was selected because the judges initially disagreed; it cannot estimate agreement across all answers.*

But look at the **51 answers where both models were unanimous, but opposed**. Repeating the vote did not make those judgments converge. Taking each model's own majority left 74 opposing majority decisions and only 16 matching ones. Both judges could stick to their answers without settling the disagreement.

Consistency helps us understand how a judge behaves, but a stable judge can still be wrong and a less stable one can sometimes be right. Independent adjudication would be needed to distinguish those possibilities.

The policy-servicing article describes later changes to task instructions and evaluation policies. Those cohorts need to stay separate from this October experiment; pooling them would make the agreement number look better without answering the same question.

## Where this leaves an engineering team

For your own tests, the basic sequence is **run the application, gather its outputs, run the evals, and summarize the results**. Start with defined inputs and acceptance criteria. Save each output with the task and evidence needed to judge it, then let the evaluator check that collection. Summarizing passes, failures, disagreements, cost and elapsed time by test case makes it easier to see where an overall score hides a problem.

Inspect the failed or disputed answers before deciding what to change in the application or the eval instructions. Then run the same tests again, keeping track of the inputs, criteria and versions. In my experiment, freezing the answers before judging let both models evaluate the same work. That is a useful boundary to preserve when comparing evaluators.

Decision-1 is worth trying for that judging step because its estimated evaluation cost was substantially lower on the fully priced subset and its votes were more consistent in the repeat study. Keep an independent check of a sample of accepted and rejected answers alongside it. That check is what lets you connect the judge's behavior to the quality of the work.

## What's Next

The useful next question is how often a judge accepts an answer that an independent review would reject. Keep the saved packets and compare those reviews with the votes before deciding which parts of the checking process you can safely automate.

