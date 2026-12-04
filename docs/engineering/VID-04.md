# VID-04 — Local narration processing and editable phrase captions

**Date:** 2026-11-14 (Asia/Kolkata)

**Status:** Pipeline implementation recorded; independent review and regional quality approval pending. **Hindi/Hinglish automatic-caption quality gate is not passed.**

## Implementation

`packages/video/src/narration.ts` adds the `NarrationProcessor` port, offline FFmpeg normalizer and local `whisper.cpp` transcriber. `apps/worker/src/video/narration.ts` configures the worker adapter. No audio is sent to Groq, Gemini, a hosted speech service or a paid API. The existing video project update API already persists edited caption text/start/end values with ownership and stale-revision checks; `validateManualCaptions()` supplies the same bounded timing validation for the manual path.

The processor accepts up to 10 MiB of WAV, WebM audio, M4A/MP4 audio or MP3 through matching content signatures and forced demuxers. It rejects video/multiple tracks, unsupported channels, malformed data and out-of-range recordings. FFmpeg runs without a shell, with local file/pipe protocols only; external MOV references are disabled. Native decoder availability is part of the source-built Linux toolchain. No filename or remote URL is accepted from scene/caption input.

Decoded audio becomes mono 16 kHz PCM16 WAV. This is format/sample normalization, not time stretching, speech trimming, noise removal or an automatic volume boost. Actual sample count determines duration; accepted audio must remain 30–60 seconds and match the script within two seconds. A decoded-size ceiling rejects suspiciously long files instead of accepting a truncated output. Returned metadata includes normalized SHA-256, duration, peak/RMS and simple active-window/noise indicators. These heuristics are not a validated speech detector or speech-quality score.

Silence/very weak audio and severe static-like noise bypass transcription and return a manual/re-record path. Other audio is transcribed locally with four CPU threads, GPU disabled, automatic language detection and translation disabled. Whisper's token/phrase timing is used; the application does not generate word timings by dividing text length. Phrase output is bounded to 120 characters at the CLI and 160 characters/120 captions at validation.

All automatic results have `reviewRequired: true`. Hindi expects predominantly Devanagari; Hinglish permits Latin/Devanagari and may mix scripts, with no automatic Roman-Hindi transliteration. Language IDs/aliases resolve through the existing catalog. Unexpected detected language, translated output or mismatched scripts return manual correction, preserving the normalized recording. Bhojpuri, Haryanvi, Punjabi, Telugu and Kannada use manual captions until specific quality profiles are validated; no blanket regional accuracy is promised.

Malformed/empty/oversized transcript data, overlapping/negative/nonfinite timings or substantial endpoints outside the recording return manual timing with the draft transcript retained for correction. Endpoints at most 0.25 seconds beyond actual audio may be clamped **with an explicit review warning**. The known 31-second endpoint on 30-second input is rejected, not silently clamped. Transcriber unavailability also preserves manual recovery; cancellation propagates rather than becoming a successful fallback. Temporary files are private and removed on success/failure/cancellation.

## Toolchain and configuration

VID-07 follow-up: the local Whisper phrase request is now 80 characters (previously 120), after a real English export exposed text overflow. These are Whisper-generated timing boundaries, not text-length timing inference. Caption cache revision is `captions-v2`; the base-model weights and the failed/unapproved Hindi/Hinglish quality gate are unchanged. See [`VID-07.md`](VID-07.md).

The worker image contains checksum-verified `whisper.cpp` v1.9.5 and the multilingual **base** model, with the correct OpenAI model MIT license and the separate engine license/source/build recipe. Tiny was evaluated but not selected as the new default. The model is local; first-time image building downloads public dependencies, while runtime transcription makes no external requests.

- `VIDEO_WHISPER_PATH`: default `whisper-cli`.
- `VIDEO_WHISPER_MODEL`: default `/opt/video/models/ggml-base.bin` in the worker image.
- `VIDEO_FFMPEG_PATH`, `VIDEO_FFPROBE_PATH`, optional `VIDEO_RENDER_WORK_ROOT`: existing video configuration.
- Whisper inference timeout: 120 seconds; decode timeout: 30 seconds; probe timeout: 15 seconds. Subprocess output and transcript file sizes are bounded.
- Base model SHA-256: `60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe`.
- Engine archive SHA-256: `ff1a9053feb509ff9d7729703355541ae9690073a6b1c40eb692c962e0dc1720`.

## Evidence and quality limits

Technical checks exercise valid phrase preservation, Hindi/Hinglish capability rules, catalog IDs, translated/language/script mismatch, silence/noise, malformed audio, empty/overlong transcript, overlap, negative/nonfinite/out-of-bounds timings, disclosed rounding repair, transcriber failure and manual correction. Actual local normalization/Whisper runs use 30/60-second English technical reference audio from the earlier VID-01 fixture, separately labelled synthetic controls, and one public Hindi benchmark.

Public Hindi source: **Google FLEURS**, `hi_in/dev`, record ID `1559`, audio `14584887621258891555.wav`, revision `86d16aee3bf3cff25a23a354882b8e36a721f9b1`, distributed under **CC BY 4.0**. Attribution: Google FLEURS contributors; [dataset/source](https://huggingface.co/datasets/google/fleurs/tree/86d16aee3bf3cff25a23a354882b8e36a721f9b1/data/hi_in/audio), [reference TSV](https://huggingface.co/datasets/google/fleurs/blob/86d16aee3bf3cff25a23a354882b8e36a721f9b1/data/hi_in/dev.tsv). For this internal benchmark only, the 10.62-second floating-point source was converted to PCM16 and padded with silence to 30 seconds; no spoken content was cut. This preparation is **not** production behavior or a representative continuous 30-second creator recording. Source/derived files remain in ignored local artifacts; they are not creator video assets.

The tiny model produced Romanized text for this Hindi sample; base produced Perso-Arabic text despite reporting language `hi`, including when explicitly forced to Hindi in a diagnostic run. The strengthened script check returns `manual/language_mismatch` for these results. **This is a failed language/script-quality finding, not successful Hindi captioning.** A single benchmark is not a native-speaker evaluation or a speech-accuracy approval. Genuine Hinglish recordings with reference transcripts and native-speaker sign-off were not supplied. Those remain required before automatic captions can be approved for the intended users. Do not replace this gate with synthetic speech, mock transcripts or model confidence.

The base-model reference run on Apple M1/arm64, 16 GiB RAM, measured approximately 7.91 seconds for the 30-second English technical reference, 15.50 seconds for 60 seconds, and 13.20 seconds for the padded Hindi benchmark. These include probing, decoding, sample analysis, model startup/detection and transcription; concurrent local builds affect results and these are not SLAs. English technical references passed timing validation in that run; the Hindi benchmark correctly required manual recovery. Original tiny-model timing overruns remain covered by explicit regression tests.

## Reproduce and handoff

Technical validation passed: full `npm run check` (235 tests passed, one opt-in Mongo test skipped), full `npm run build`, source-built worker image, local 30/60-second normalization/Whisper smoke, and the final non-root Linux integration check. Linux converted audio-only MP4/M4A to measured 30.016-second PCM, rejected corrupt/29/61-second recordings, transcribed the English reference, gated Hindi to manual correction and removed temporary jobs. The earlier fixture-generation error was corrected by explicitly selecting the installed MP4 muxer; no production acceptance check was relaxed. Retained results/provenance are in [`evidence/vid04-narration.json`](evidence/vid04-narration.json). **These passes do not approve Hindi/Hinglish caption accuracy.**

```sh
npm run typecheck
npx vitest run tests/vid04-captions.test.ts
# After installing the local tools/base model and generating VID-01's English WAV fixtures:
npm run vid04:smoke
# Optional consented/reference WAV files (30–60 sec; expected duration defaults to 30):
VID04_HINDI_FILE=/absolute/reference.wav VID04_REFERENCE_DURATION=30 npm run vid04:smoke
# Build the complete offline worker without starting services:
docker build --target worker -t creatorpulse-vid04-worker .
```

`VID04_HINGLISH_FILE` optionally adds a genuine Hinglish recording. `VID04_OUTPUT` changes the ignored evidence directory. Local smoke defaults to the existing VID-03 FFmpeg binaries, VID-01 Whisper CLI and `.ci-artifacts/vid04/ggml-base.bin`; explicit `VIDEO_*` paths override them. Fetch the base model from `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin` and verify the recorded SHA-256. The smoke harness's synthetic Hindi transcript is labelled a control-flow fixture and cannot count toward quality acceptance.

`scripts/vid04-container-check.ts` validates actual Linux M4A→PCM conversion, corrupt/29/61-second rejection, real local Whisper inference, script-quality gating and temporary-file cleanup as a non-root user. WAV and M4A have direct fixture evidence; WebM/MP3 decoder paths are installed but still need representative device recordings in release QA. Source artifacts and test transcripts are not telemetry and must not be logged publicly.

**Integration boundary:** This task supplies the worker processing port and manual-caption validation. The HTTP upload endpoint remains the canonical PCM WAV intake from VID-02. Raw compressed upload staging, job dispatch/status, normalized-media persistence, caching/provenance, allowance/retention and cancellation orchestration belong to VID-05. The recording/upload and caption-editing screens remain VID-06. VID-04 does **not** add a video button or pretend those integrations already exist. No frontend/browser testing, API restart, Atlas mutation or customer-data reset was performed.
