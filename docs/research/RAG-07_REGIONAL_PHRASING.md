# RAG-07 regional phrasing review packet

## Candidate and status

Start the review with conversational Bhojpuri in Devanagari for short education explainers. The CreatorPulse language catalog and LANG-02 already cover Bhojpuri, which gives the review an existing baseline. Confirm the candidate with creators and native speakers for the intended audience. The RAG-05 study decision is on hold. The lines below are original drafts prepared for internal review. Their naturalness, intended audience and permission for use in generation prompts still need to be recorded before admitting them to a catalog.

| ID     | Spoken function       | Draft line for review                                    |
| ------ | --------------------- | -------------------------------------------------------- |
| BHO-01 | Ask for a prediction  | रउआ का सोचत बानी? पहिले आपन अंदाजा लगाईं।                |
| BHO-02 | Move to the next step | पहिले एह हिस्सा के देखीं। फेर अगिला हिस्सा पर चलीं।      |
| BHO-03 | Invite a comparison   | अब एक बेर रुक के दूनो के तुलना करीं। रउआ के का फरक लउकल? |
| BHO-04 | Close with a recap    | अब आपन बोली में एक लाइन में बताईं कि का देखनी।           |

Metadata for each line is `bho`, Devanagari, short education explainer, respectful conversational tone and review version `draft-1`. The lines carry no researched facts. Record the reviewer’s intended audience or variety, preferred wording, reason for any revision and disposition for each ID. Before approval, record who contributed the final wording, the allowed uses, approval date and review version. Use the existing [LANG-02 review rubric](../engineering/LANGUAGE_EVALUATION.md#human-review-rubric) for fidelity, naturalness and suitability when read aloud.

## Implementation after the study decision

1. Admit reviewed, permitted versions into a separate style catalog. Match the requested language and script first, then format and tone. Include a small set of matching examples in a bounded style section. Empty or unmatched selections use the normal drafting path.
2. Keep evidence and style examples in separate inputs. Checked generation currently admits Hindi water-cycle fact lines by exact match. For a checked Bhojpuri draft, review the Bhojpuri wording of each fact against its original source and preserve the source ID, scope, dates and excerpt. Lock those reviewed factual lines in both arms. Restrict phrasing examples to non-factual openings, transitions and closing actions. Build citation offsets from the final assembled script.
3. Verify exact language and script selection, the empty and mismatched catalog paths, and preservation of fact text, citations and source dates. Include a fixture with an example containing an invented factual statement and reject it. Confirm that approved samples can be disabled independently of checked evidence.

## Paired read-aloud review

After candidate and budget confirmation, prepare two drafts for each brief with the same model, facts, length, format and tone. Vary only the reviewed style examples. Hide which arm produced each draft and balance presentation order across reviewers. Have native reviewers read both drafts aloud. Keep line boundaries for scoring and count each distinct line that needs a spoken rewrite once. Record a naturalness score and whether each draft is ready to say aloud. Audit both drafts for factual fidelity and requested language and script. Record incomplete pairs and reasons alongside the counts of usable pairs.

The proposed gates are at least 20% fewer median lines to rewrite, at least 80% of styled drafts judged natural enough to say aloud, and no factual or language-fidelity regression. Report each arm’s median, the paired sample size and the denominators. A zero baseline median leaves percentage improvement unmeasurable. See [PRD §20](../product/PRD.md#validation-and-rollout-decisions) for the rollout criteria.
