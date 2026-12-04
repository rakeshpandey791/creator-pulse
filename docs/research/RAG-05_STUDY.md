# RAG-05 creator comparison

## Current decision

**Hold expansion as of 2026-12-01.** Recruitment is open. Zero creators have enrolled and zero paired sessions or independent claim audits have been recorded. The technical rehearsal and fixture tests verify workflow behavior. The creator outcome, provider budget decision and production rollout are pending. RAG-06 and RAG-07 depend on a recorded go.

## Recruitment

Recruit 8–12 adults who make Hindi short-form school-science videos and have roughly 10,000–100,000 followers on the channel they use for that work. Confirm the audience size and Hindi short-form focus from the public channel or the creator. Ask for two comparable water-cycle briefs they would consider filming. Screen for at least one thin or genuinely disputed topic in the cohort and note when it falls outside the source register. Use referrals to reach additional eligible creators.

| Public lead                                                                        | Why to screen                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Science and Fun Shorts](https://www.youtube.com/channel/UC5MIGW6hQ0WS8FjGKo9KhrQ) | Short science channel. Check school-level topic fit, creator availability and current audience size.                                                          |
| [Science Corner](https://www.youtube.com/channel/UC5-_S9SJBPJxgEvezePjssA)         | Hindi school science and short explainers. Check audience size and current posting.                                                                           |
| [SciMyth](https://www.youtube.com/channel/UCuBu1ax4IkB4xUsqq1MTuAw)                | Hindi science Shorts. Check fit for school-level water-cycle explainers and the audience band.                                                                |
| [Science E-Pathshala](https://www.youtube.com/channel/UCcWrePoOJVX5ZGWImsYj2Kw)    | Hindi NCERT science lessons. Check short-form activity and audience size or request referrals.                                                                |
| [PS Sukhipur Shikohabad](https://www.youtube.com/watch?v=8Ht8F_pdvM4)              | Published a one-minute Hindi water-cycle explainer. Screen the adult editor or ask for teacher-creator referrals.                                             |
| [Teaching Tips Guru](https://www.youtube.com/channel/UCwHB5bHw6ktcwzFF3YNYd_Q)     | Publishes teaching Shorts and is above the target follower band in the public listing. Use it as a referral lead.                                             |
| [ProTeens Academy](https://proteensacademy.com/)                                   | Runs Hindi/English Class 6–10 science channels and publishes Shorts. Its site lists its channels below the cohort’s follower band. Use it as a referral lead. |

These public leads are at the screening stage. The owner will send the first invitations. Use a public business contact or an introduction and record replies in restricted research notes.

**Hindi invitation**

Suggested subject **हिंदी विज्ञान वीडियो बनाने वाले क्रिएटर्स के लिए रिसर्च का निमंत्रण**

> नमस्ते! मैं CreatorPulse पर काम कर रहा हूँ। हम हिंदी में छोटे विज्ञान वीडियो बनाने वाले क्रिएटर्स के साथ स्क्रिप्ट लिखने के दो तरीके आज़मा रहे हैं। क्या आप 45–50 मिनट की ऑनलाइन रिसर्च बातचीत में शामिल होना चाहेंगे? आप जल चक्र से जुड़े दो छोटे विषय ला सकते हैं जिन पर आप सच में वीडियो बनाना चाहेंगे। हम देखेंगे कि आपको रिकॉर्ड करने लायक स्क्रिप्ट तक पहुँचने में कितना समय लगा और क्या बदलना पड़ा। भाग लेना आपकी मर्ज़ी है। शुरू करने से पहले हम बताएँगे कि आपके नोट्स कैसे इस्तेमाल होंगे और आपकी सहमति लेंगे। अगर आप इच्छुक हैं, तो क्या मैं आपको पूरी जानकारी भेजूँ?

## Facilitation and audit

1. Before the first session, record the agreed provider budget. Apply the [consent and capture procedure](RAG-01_SOURCE_AUDIT.md#creator-baseline-recruitment-and-session). Explain Groq and Gemini processing and keep private briefs, consent references and raw notes in restricted storage outside the repository. Use a study code in the analysis file. Capture the first consented current-flow attempt for the outstanding RAG-01 baseline.
2. Review two distinct briefs of similar difficulty for each creator. Label them A and B before assigning arms. Keep audience, Hindi language, platform, length, device, credit rules, configured Groq/Gemini models and retry policy comparable. Record the actual model and fallback per request in restricted notes. The sourced arm enables the cohort flag. The current arm uses the same build with the flag off. Use isolated study accounts and matched profiles so the two attempts have separate saved drafts.
3. Assign the four sequences in rotation. Start with current A then sourced B, sourced A then current B, current B then sourced A, and sourced B then current A. Balance supported and thin/disputed briefs across the two arms. Schedule 20 minutes per attempt. Start the clock at the first topic entry and stop when the creator says they would record the draft, abandons it or reaches the cutoff. Include setup delays after topic entry and ordinary fact searches. Record interruptions and incomplete or unattempted outcomes.
4. Count each distinct factual change once. Track external lookups in the notes. Record request totals, elapsed generation time, settled credits and provider cost for all attempts, including retries and failures. Use isolated provider usage records to cover Explore, angle selection, drafting and fallback. Final-operation telemetry alone can omit earlier calls. Record cost as unknown when a run cannot be attributed. Use the existing pilot retrieval timer for the sourced lookup, with one observation per attempt where a lookup ran.
5. Have a second reviewer inspect both arms’ material claims and every passage displayed as verified, including any claim shown before an edit. Check the source link, authority, publication and effective dates, scope and whether the reviewed excerpt supports the exact claim. Count a verified badge on an unsupported passage as a failed citation. Record withheld claims and fallback screens separately, with no verified badge for a disputed fact. Keep claim text and source-by-source records in restricted notes.

On the study API, take `GET /v1/health/metrics` snapshots after idea detail loads and after each generation attempt finishes. Compare the totals of `pilot_evidence_requests_total` and `pilot_evidence_latency_ms` across coverage labels. With exactly one recorded lookup and no other traffic, the latency total difference is that lookup’s elapsed time. Capture retries in separate intervals and record the slowest observed lookup for that creator attempt. Leave the value unknown if concurrent traffic, a missed interval or a restart makes the observation ambiguous.

## Aggregate the comparison

Use [the study evaluator](../../scripts/rag05-study.mjs) with a restricted JSON file. It prints aggregates and returns a hold when creator outcomes, comparable settings, citation review or budget evidence are incomplete. Run without a path to see the current empty report. Use `kind: "rehearsal"` for practice data.

```sh
node scripts/rag05-study.mjs /private/research/rag05-measurements.json
```

| Field             | What to enter                                                                                                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Study             | `kind: "creator_study"`, `participants`, and `maxAddedProviderMicrousdPerAttempt` for the agreed incremental provider budget                                                                                                                                                       |
| Participant       | Unique pseudonymous `code`, `consented: true` after written confirmation, and two `attempts` in actual assigned order                                                                                                                                                              |
| Attempt settings  | `arm` current or sourced, `brief` A or B, `coverageCase` supported, sparse or conflicting, and the same non-secret `settingsKey` for each creator’s matched setup                                                                                                                  |
| Outcome           | `outcome` record_ready, incomplete or not_attempted. Record `seconds` for completed/incomplete attempts and `edits` for completed attempts. For other outcomes record a `reason` of source_gap, provider_error, time_limit, creator_declined, interruption, not_scheduled or other |
| Operations        | `credits`, `generationMs`, `providerCostMicrousd`, and for sourced attempts `retrievalMs` if a lookup ran and `externalRetrievalCostMicrousd`. One USD equals one million microdollars. Use null for unknown measures and zero for a confirmed zero                                |
| Independent audit | `verifiedClaims`, `auditedVerifiedClaims`, `unsupportedVerifiedClaims`, `auditedMaterialClaims` and `unsupportedMaterialClaims`. Enter verified-claim counts of zero when confirmed that no verified claims were shown                                                             |

The completion denominator includes all assigned attempts. The time and edit medians use complete pairs with matching settings. Report the number of pairs, order, actual model/fallback mix, source coverage, failure reasons and audit counts. Treat results from 8–12 creators as directional. The proposed thresholds are at least a 20% reduction in median elapsed time, no increase in median substantive edits, no decline in completion and zero unsupported claims displayed as verified. The engineering targets are retrieval p95 at or below 2 seconds, zero added creator credits for matched completed drafts, zero external retrieval-service spend and provider cost within the agreed budget. Confirm the thresholds and provider budget before collecting results.

## Enable and roll back

Apply migrations 011 and 012 in the isolated study environment. Set `RAG_PILOT_CREATOR_IDS` to the study’s sourced accounts and reload that API. Verify one enrolled and one other account against a Hindi water-cycle brief. For rollback clear the list and reload the study API. Check that the next draft uses the current flow and that the saved sourced draft and its credit history still load. Hold expansion when the gate report says hold or the independent audit is incomplete. Review the findings before changing any production flag.

## Technical rehearsal

QA-04's deterministic language and safety review passed. The RAG-02 through RAG-05 fixture suites passed 44 checks, including checked-draft persistence with the real MongoDB validators and scoped credit ledger. The application's allowlist factory enabled retrieval for the enrolled fixture and excluded a second account. Clearing the flag in the disposable environment restored standard generation and the prior sourced draft stayed readable. Four Chrome fixture journeys passed on desktop and mobile, covering the Hindi water-cycle draft and a missing-source fallback. These checks used fixture provider responses.
