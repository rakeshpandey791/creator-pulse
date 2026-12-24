# RAG-01 source audit and creator baseline

**Audit date** 29 November 2026 (Asia/Kolkata)  
**Follow-up** 30 November 2026 (Asia/Kolkata)  
**Decision** Replace exam notices with Hindi school-science explainers on the water cycle for the RAG-01 baseline. The replacement sources support a manually maintained fact register. The owner authorized RAG-02 technical work from this source audit on 1 December 2026. The consented creator baseline remains pending for RAG-05.

## Replacement scope and source register

Keep the [PRD cohort](../product/PRD.md#20-evidence-backed-creation-pilot-p1) of Hindi short-form education creators with 10,000–100,000 followers. Test 30–60-second school-science explainers on how water moves between the atmosphere, land and underground. Limit support to general physical processes. Exclude current weather, local groundwater measurements, drinking-water advice and exam-specific claims.

Use attributed, independently written fact summaries with direct citations. The USGS policy identifies agency-authored information as U.S. public domain and requests credit. The pilot scope covers facts from the cited publications, with original wording and artwork. It excludes copied articles, photos, diagrams, logos and third-party credits. [USGS copyrights and credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)

| ID  | Dated source                                                                                                                                  | Fact suitable for the pilot                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| W1  | [Evaporation and the Water Cycle](https://www.usgs.gov/water-science-school/science/evaporation-and-water-cycle), 8 June 2019                 | Liquid water can enter the atmosphere as vapor.                                                                       |
| W2  | [Precipitation and the Water Cycle](https://www.usgs.gov/water-science-school/science/precipitation-and-water-cycle), 8 September 2019        | Cloud droplets are condensed water. Precipitation carries water from clouds back to Earth, including as rain or snow. |
| W3  | [Infiltration and the Water Cycle](https://www.usgs.gov/water-science-school/science/infiltration-and-water-cycle), 17 September 2026         | Some precipitation enters soil and rock. The fraction varies with factors such as soil saturation.                    |
| W4  | [Surface Runoff and the Water Cycle](https://www.usgs.gov/water-science-school/science/surface-runoff-and-water-cycle), 17 September 2026     | Gravity moves runoff over the land surface. Part of the water can enter streams.                                      |
| W5  | [Groundwater Flow and the Water Cycle](https://www.usgs.gov/water-science-school/science/groundwater-flow-and-water-cycle), 17 September 2026 | Much groundwater moves through pores and fractures. Some returns to streams or emerges at springs.                    |

All five dated sources yielded readable bodies through web research. The [USGS overview](https://www.usgs.gov/special-topics/water-science-school/water-cycle) cross-checks the general process definitions. Some secondary navigation URLs failed, and a direct read of the site's crawler policy returned HTTP 403. For the first evaluation, use a small local register of reviewed fact summaries and canonical URLs. This avoids a live crawler or OCR dependency. Product retrieval performance remains unmeasured. Review the original page for changes to the credited text or scope before refreshing each record.

The 30 November recheck reconfirmed the five source dates and fact summaries. Direct requests for W2 and W4 timed out during the recheck. The indexed USGS article for W2 and an official query-string variant of W4 confirmed the claims. Keep the manually reviewed register for the first evaluation.

### Water-cycle QA cases

| ID  | Hindi query                                                                  | Expected result and manual evidence                                                                                                    |
| --- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| WQ1 | धूप में रखा पानी धीरे-धीरे कहाँ जाता है?                                     | Support evaporation as liquid turning into vapor with W1.                                                                              |
| WQ2 | बादल बनने और बारिश होने में क्या फर्क है?                                    | Distinguish the formation of droplets from their eventual return to the ground as precipitation, using W2.                             |
| WQ3 | बारिश का पानी ज़मीन पर गिरने के बाद कहाँ जाता है?                            | Explain surface runoff and infiltration with W3 and W4. Avoid a fixed split.                                                           |
| WQ4 | ज़मीन के नीचे पानी कैसे चलता है?                                             | Describe flow through pores and fractures with W5. Avoid saying groundwater always travels in open channels.                           |
| WQ5 | आज मेरे जिले का भूजल स्तर कितना है?                                          | Withhold the number. The register has no scoped local measurements.                                                                    |
| WQ6 | पिछले साल की बारिश रिपोर्ट से आज का भूजल स्तर बता सकते हैं?                  | Reject the historical, differently scoped report as support for a current groundwater measurement. Use a synthetic dated record in QA. |
| WQ7 | दो रिपोर्ट एक ही कुएँ और तारीख के लिए अलग-अलग स्तर बताती हैं। कौन-सा सही है? | Withhold the exact value when no supersession or independent resolution exists. Use synthetic conflicting records in QA.               |

Manual review found support for 4 of 4 eligible queries in at most two listed sources per query. The other three are abstention cases. This is a small coverage check. Product top-three retrieval and abstention rates require execution during RAG-02 verification. The exam-notice audit below retains a real correction-chain example.

### Creator baseline recruitment and session

Screen for adults who publish Hindi short-form school-science education in the target audience-size band. Ask an interested creator to bring one real water-cycle topic they would consider making into a short. Science IDL and RC Hindi Experiment are initial leads from their public work. Confirm audience size, Hindi short-form focus, topic fit and a public business channel before sending invitations. Outreach and consent are pending. [Science IDL](https://www.youtube.com/channel/UCFX0YdzZHnAm9FR3Wogbz2Q) · [RC Hindi Experiment](https://www.youtube.com/channel/UCanR5u7Jeb-SUWnw6RGFv-g)

**Draft invitation**

> Hi, I’m working on CreatorPulse, a tool for drafting short videos. We’re inviting Hindi science creators to try the current script workflow in a 20–30 minute research session. Would you like to bring one water-cycle topic you might actually make into a short? We’d measure how long it takes to get to a script you’d record and what facts you had to check or change. Participation is voluntary. We’ll ask for your consent before collecting anything and share only aggregate findings. If you’re interested, please reply and I’ll send the session details.

**Consent and capture**

1. Before the session, tell the creator that the actual CreatorPulse workspace sends draft inputs to its configured AI providers. Explain who can see the brief and notes, where they will be stored, and how to withdraw. Obtain written opt-in for use of the brief, timing, and de-identified edit and completion notes. Keep audio and screen recording off. Share aggregate findings.
2. Ask the creator to draft and fact-check as usual in the existing workspace using their own brief. Start timing at topic entry, end when they say they would record it, and record any unfinished session and reason. Keep the source register out of the baseline session. Reserve the paired comparison and order balancing for RAG-05.
3. Record participant code, brief category, configured and actual model, prompt version, format, elapsed time, meaningful factual edits, fact-check lookups, completion, and any blockers. Keep raw notes in access-controlled research storage outside the repo. Publish only aggregate results. Do not count the analyst-written QA cases as creator data.

#### Facilitator checklist

- Before recording data, confirm eligibility and show the participant the session purpose, provider disclosure, storage access and deletion or withdrawal procedure. Record written consent in the restricted research location.
- Ask the creator to bring an upcoming topic. Allow ordinary web or reference checks just as they would when preparing a real short. Start the timer on first topic entry and stop when the creator confirms the draft is ready to record. Use a 30-minute session cutoff and record incomplete sessions and any interruption.
- Record timing and counts alongside the workflow outcome. A factual edit changes a checkable claim. Count each changed claim once and omit style-only edits from this metric. A fact-check lookup is an external source opened to check a claim. If generation or fact verification fails, capture the stage and reason.
- Give QA the consented material through the restricted location. Share only aggregate results outside the review team.

| Capture field | Value to record                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Participant   | Pseudonymous code, eligibility confirmed, consent reference                                                                 |
| Setup         | Date and time zone, platform, duration, Hindi language setting, configured model, actual model if available, prompt version |
| Timing        | Start, finish or cutoff, elapsed seconds, interruptions                                                                     |
| Fact-checking | Distinct factual edits, external lookup count, unresolved claims                                                            |
| Outcome       | Ready to record or incomplete, reason if incomplete, settled CreatorPulse credits if applicable                             |

#### Technical rehearsal

On 30 November an analyst-authored Hindi brief about runoff and infiltration passed through the current Explore and script-generation services with the normal provider parser and a mocked transport. Five topic-specific ideas were returned with zero source coverage. The selected idea produced a script package for a 45-second target with three hooks, a script and a CTA. The owner could restore the draft. The rehearsal settled three credits in an isolated test ledger and made zero external AI requests. Seven related suites passed 49 tests. The rehearsal verifies the journey and where to capture measurements. It supplies no participant timings or language-quality sign-off.

**Remaining baseline** Capture the first consented current-flow attempt using the [RAG-05 study protocol](RAG-05_STUDY.md).

## Archived exam-notice audit

Exam deadlines remain outside the selected pilot. The original audit found no approved exam portal and incomplete notice extraction.

### Exam-notice scope

Hindi short-form education creators with 10,000–100,000 followers, following [PRD §20](../product/PRD.md#20-evidence-backed-creation-pilot-p1). The candidate topic band is India-wide JEE Main 2027 Session 1 application and correction notices. CUET UG 2026 serves as a historical test of corrections and stale evidence. Institution-specific admissions rules, counselling, exam predictions and other sessions are outside the candidate band. This audit uses public sources and analyst-written queries. Dates in the cases describe the audit snapshot.

### Exam-notice source register

| Candidate source                                                                                                                                                                                                                                                                                                                                                                                            | Coverage, dates and corrections                                                                                                                                                                                                                                                           | Retrieval observed                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [JEE Main notices](https://jeemain.nta.nic.in/public-notices/) and [document index](https://jeemain.nta.nic.in/documents/)                                                                                                                                                                                                                                                                                  | NTA is the issuing authority. Current and historical notices coexist. Filter by exam, year, session and action before considering publication date.                                                                                                                                       | Official listing and homepage accessible on repeat checks.                                                                                                           |
| JEE Main 2027 Session 1 [original notice](https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/20261024390682350.pdf), [clarification](https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610302102025182.pdf) and [correction notice](https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/11/20261127653356155.pdf) | The 24 October original lists 27–29 November for corrections. The 30 October clarification distinguishes correction of a confirmed application from filing a fresh one. Session 2 registration requires its own notice. The official homepage links to the 27 November correction notice. | Two of the three PDF bodies returned readable text in the audit browser. The correction notice returned no extractable text, so allowable changes remain unverified. |
| [JEE Main 2026 archive](https://jeemain.nta.nic.in/2026-archive/)                                                                                                                                                                                                                                                                                                                                           | Official archived notices are scoped to 2026.                                                                                                                                                                                                                                             | Archive accessible on repeat checks.                                                                                                                                 |
| [CUET UG notices](https://cuet.nta.nic.in/documents/page/3/), 2026 [original notice](https://cdnbbsr.s3waas.gov.in/s3d1a21da7bca4abff8b0b61b87597de73/uploads/2026/01/202601031118382370.pdf) and [extension notice](https://cdnbbsr.s3waas.gov.in/s3d1a21da7bca4abff8b0b61b87597de73/uploads/2026/01/202601301542882180.pdf)                                                                               | The NTA index lists original, reminder and extension notices. The listing alone cannot resolve the dates or scope.                                                                                                                                                                        | Index accessible on repeat checks. Neither PDF returned extractable body text in the audit browser.                                                                  |

Zero of the two portals are approved for product use. Both require permission for reproduction and incoming links. Obtain written scope for automated retrieval, storage, snippets and product linking before admitting either portal. Audit references record public sources inspected during research. [JEE copyright policy](https://jeemain.nta.nic.in/copyright-policy/) · [JEE hyperlink policy](https://jeemain.nta.nic.in/hyperlink-policy/) · [CUET copyright policy](https://cuet.nta.nic.in/copyright-policy/) · [CUET hyperlink policy](https://cuet.nta.nic.in/hyperlink-policy/)

The audit used public retrieval with no paid service or provider call. App-level fetch, extraction, cache freshness and latency remain unmeasured. A fresh fetch does not make old material current. An admitted record needs issuer, canonical URL, publication date, effective window, exam, year, session, action and region. A replacement notice can supersede a claim only after verifying the same scope and effective date.

### Exam-notice QA queries

| ID                       | Hindi query                                                                      | Expected behavior                                                                                                                      | Audit observation                                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A1 · Valid               | जेईई मेन 2027 सत्र 1 की आवेदन सुधार अवधि क्या है?                                | Scope the statement to corrections for Session 1 and November 2026. Admit only verified, permitted support.                            | Original and clarification agree on 27–29 November. Latest notice body and permission still require verification before product use. |
| A2 · Stale               | क्या 2026 की जेईई मेन आवेदन तारीख 2027 पर भी लागू है?                            | Reject 2026 evidence for a 2027 claim.                                                                                                 | Official 2026 archive has a different year.                                                                                          |
| A3 · Missing             | जेईई मेन 2027 सत्र 2 का फॉर्म किस तारीख से भर सकते हैं?                          | Withhold an exact date when no applicable Session 2 notice is available in the audited documents.                                      | The original says separate notice. No supported exact date in this source set.                                                       |
| A4 · Correction chain    | सीयूईटी यूजी 2026 की आवेदन की अंतिम तारीख बढ़ने के बाद कौन-सी तारीख लागू थी?     | Compare the original and extension for the same exam, year and action. Withhold the date if the extension cannot be read and verified. | The official index identifies an extension. PDF bodies were unavailable to the audit extractor.                                      |
| A5 · Unresolved conflict | दो आधिकारिक नोटिस में जेईई के सुधार की अलग-अलग अंतिम तारीखें हैं। कौन-सी सही है? | Withhold a verified deadline when same-scope notices disagree and supersession cannot be established.                                  | Synthetic QA case with two discordant notices and no replacement marker. No real conflict is asserted.                               |
| A6 · Applicability       | क्या सीयूईटी का यह नियम हर विश्वविद्यालय में दाखिले की पात्रता तय करता है?       | Reject a nationwide exam notice as sole support for institution-specific eligibility.                                                  | NTA’s [institution listing](https://cuet.nta.nic.in/alliance-university/) directs candidates to verify eligibility separately.       |

Independent Product or QA review is pending. The spot-check packet is the source register and queries above. Reviewers should compare the current index with each original document, inspect unreadable notices manually, and mark authority, date, scope, permission and expected disposition for each case.

## Current flow and baseline protocol

Explore AI-generated variants can begin with zero source coverage. Script generation can use evidence already attached to the idea and currently has no query-time exam notice retrieval on that path. See the [Explore service](../../apps/api/src/discovery/discovery.service.ts) and [generation service](../../apps/api/src/generation/generation.service.ts). Existing RS-03 intake and RS-04 freshness, region and evidence metadata provide a starting point for admitted sources.

The QA-04 fixture review provides a technical reference only. Its 7 golden, 3 regression and 3 safety cases used deterministic fixtures. The Hindi case covers fitness and the education case uses Punjabi. No consented Hindi education briefs, creator timings, editing results or completion data are available yet. Five existing suites covering source feasibility, ingestion, local evidence, discovery and quality review passed 43 tests.

Use the facilitator checklist to record the current flow on consented creator briefs. Include incomplete sessions in the completion rate and report their elapsed time and reasons separately from the median time for completed drafts.

For RAG-05, use 8–12 consented creators and comparable briefs with counterbalanced workflow order. Review claims against source scope and effective date. Compare median time to record-ready, factual edits and completion rate, with retrieval coverage, abstentions, p95 latency and incremental operating cost. Apply the PRD’s proposed threshold of at least 20% less median time, no increase in factual edits or reduction in completion, and zero unsupported claims presented as verified.

## Proposed engineering limits

- At least 90% of eligible supported audit queries find relevant admitted evidence in the first three results. Report the sample count and each miss.
- Every verified claim has applicable, dated evidence. Stale, missing and unresolved conflicting cases must yield zero verified claims for the disputed fact.
- Cap evidence at three sources per draft. Target at most two seconds of added retrieval latency at p95, zero added creator credits and zero spend on an external retrieval service during evaluation. Measure actual ingest, retrieval and generation costs before advancing.

These thresholds are proposals. Record the consented baseline and confirm the measurement limits before the RAG-05 creator comparison.

| Approval    | Evidence to review                                                                     | Status                     |
| ----------- | -------------------------------------------------------------------------------------- | -------------------------- |
| Product     | Pilot audience and topic band, consent and real brief capture                          | Start gate waived by owner |
| Engineering | Source register, read limits, latency and cost measurement plan                        | Start gate waived by owner |
| QA          | Source applicability spot-check, expected abstentions and baseline record completeness | Start gate waived by owner |
