# VID-01 — Free video toolchain and design feasibility

**Date:** 2026-11-14 (Asia/Kolkata)  
**Status:** Implementation/feasibility evidence recorded; independent review and QA pending.  
**Scope:** Local capability experiment and design decision only. No production video UI, API, worker or paid provider was introduced.

## Decisions and eligibility

The owner explicitly confirmed **Individual** development and explicitly approved the six Voice / Preview / Export desktop/mobile drafts in Google Stitch during this task. Screen IDs are in `../design/SCREEN_INVENTORY.md`; project: [CreatorPulse](https://stitch.withgoogle.com/projects/3503066722097683519). This approval applies to the six video-flow drafts, not every historical MVP screen or an implemented application.

| Component                | Decision                                                                                               | License / evidence                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Remotion                 | Eligible under the published individual Free License; preferred future React preview/rendering adapter | Source-available proprietary license, not MIT/open source. Recheck on organizational change. No production dependency installed in VID-01      |
| FFmpeg                   | A minimal local **8.0.1 source build** with GPL/nonfree disabled was used                              | `ffmpeg -L` reports LGPL 2.1-or-later; configure/source preserved under artifacts                                                              |
| Prebuilt FFmpeg packages | Rejected as a distributable production choice                                                          | The examined darwin-arm64 installer and ffmpeg-static binaries both reported `--enable-nonfree`; package-level licensing alone is insufficient |
| Local transcription      | whisper.cpp release tag **v1.9.5**, CPU, four threads, multilingual `tiny` model                       | MIT implementation; upstream model/source provenance and hashes below. Internal version banner says `1.9.5-dev` despite release tag            |
| Raster fixtures          | Sharp **0.35.5**, SVG geometry and Noto Sans Devanagari                                                | Sharp Apache-2.0; Noto SIL OFL 1.1 retained alongside font. Transitive native-library notices must be included in any later distribution       |
| Infrastructure           | Existing Node/Nest/React/BullMQ/Mongo plan; local artifact storage for this experiment                 | No cloud service, API credential, paid voice or subscription required                                                                          |

Reference sources checked: [Remotion license](https://www.remotion.dev/docs/license/pricing), [full Remotion license](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md), [FFmpeg licensing](https://www.ffmpeg.org/legal.html), [Whisper model/software](https://github.com/openai/whisper), [whisper.cpp v1.9.5](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.5), [Noto Devanagari](https://github.com/google/fonts/tree/main/ofl/notosansdevanagari).

This records the published licensing category and the owner's declaration, not a general legal clearance for codecs, voice recordings or third-party media. No downloaded nonfree binary is selected for application/container distribution. Future deployment must retain exact build configuration, source and notices. Free tooling does not make hosted computing free.

## Measured local profile

- Apple M1, arm64, eight logical CPUs, 16 GiB RAM; Node v23.11.0, Apple Clang 15.
- CMake 4.4.4 in an isolated Python 3.13 virtual environment; no global tool installation or production package dependency change.
- FFmpeg uses only local file protocol, native MPEG-4 Part 2/AAC, 720×1280 yuv420p, 30 fps, four encoding threads. No GPU encoder, GPL or nonfree codec libraries.
- whisper.cpp built with `GGML_METAL=OFF`, `GGML_ACCELERATE=OFF`, using CPU and four transcription threads. Tiny is a capability baseline, not an approved regional-language quality model.
- One process per stage; one retained measured run per duration. Process startup/model loading included, OS caches may be warm. `/usr/bin/time -l` records CPU and peak resident memory. These simple fixtures do not establish production concurrency or latency SLAs.

| Audio/video duration | Render wall time | Render user CPU | Peak render RSS | Transcribe wall time | Peak transcribe RSS | MP4 bytes | Caption segments |
| -------------------- | ---------------- | --------------- | --------------- | -------------------- | ------------------- | --------- | ---------------- |
| 30 sec               | 1.551 sec        | 3.28 sec        | 58,556,416      | 0.955 sec            | 293,126,144         | 2,378,213 | 3                |
| 60 sec               | 2.534 sec        | 6.13 sec        | 56,049,664      | 1.632 sec            | 321,617,920         | 4,756,168 | 6                |

Both MP4s were probed: exactly 30/60 seconds, 720×1280, MPEG-4 video and AAC audio present. Extracted frame inspected locally: phone/timer/notebook diagram geometry and centered Devanagari caption are legible with no clipped glyphs. This is a technical fixture, **not the approved final video visual design**.

### Limitations and findings

1. English speech is the upstream `samples/jfk.wav`, repeated/truncated to the target duration. It is used only as an internal reference fixture; do not reuse it in creator videos. MacOS `say` produced an empty audio file in this environment and was not used. The harness now rejects zero-duration audio before looping, avoiding an infinite empty-input loop.
2. Hindi phrases test visual shaping only. They do **not** correspond to the English speech. This experiment does not pass narration/caption semantic synchronization or native-language quality acceptance.
3. The 30-second Whisper transcript ends at **31 seconds** (`captionTimingWithinAudio=false`); the 60-second sample ends at 60 seconds. VID-04 must validate/clamp/resegment to measured audio duration and test overlap/ordering without silently removing speech. This known raw-model output defect is retained in the report.
4. No Hindi/Hinglish/Bhojpuri human-recording evaluation or WER target is claimed. Obtain representative consented recordings and native-speaker review in VID-04/VID-07; provide manual caption corrections/timings for unsupported quality.
5. MPEG-4 Part 2 is a benchmark codec. H.264/MP4 production compatibility and an appropriate encoder build remain VID-03 gates. No claim that every social platform accepts this capability fixture.
6. Remotion preview/browser rendering was not benchmarked because browser-related testing is excluded in this chat. Its free eligibility is confirmed, but the FFmpeg numbers must not be presented as Remotion performance. Use the replaceable renderer boundary; source-built FFmpeg/SVG is the documented free alternative if Remotion later becomes ineligible.
7. The ongoing Atlas connectivity / in-memory persistence and provider quota findings from AI-05 remain unresolved release risks; this offline feasibility task does not fix or waive them. The user explicitly requested VID-01 after those findings; no additional planned video implementation has begun.

## Reproduce locally (macOS arm64)

Harness: `scripts/vid01-benchmark.mjs`. Artifacts are under ignored `.ci-artifacts/vid01/`, never production assets. No API keys are read by the harness.

```sh
mkdir -p .ci-artifacts/vid01/tools
npm install --prefix .ci-artifacts/vid01/tools --no-save --package-lock=false sharp@0.35.5
python3 -m venv .ci-artifacts/vid01/venv
.ci-artifacts/vid01/venv/bin/pip install cmake==4.4.4
curl -fsSL https://ffmpeg.org/releases/ffmpeg-8.0.1.tar.xz -o .ci-artifacts/vid01/ffmpeg-8.0.1.tar.xz
tar -xf .ci-artifacts/vid01/ffmpeg-8.0.1.tar.xz -C .ci-artifacts/vid01
curl -fsSL https://github.com/ggml-org/whisper.cpp/archive/refs/tags/v1.9.5.tar.gz -o .ci-artifacts/vid01/whisper-v1.9.5.tar.gz
tar -xzf .ci-artifacts/vid01/whisper-v1.9.5.tar.gz -C .ci-artifacts/vid01
curl -fsSL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin -o .ci-artifacts/vid01/ggml-tiny.bin
curl -fsSL 'https://raw.githubusercontent.com/google/fonts/main/ofl/notosansdevanagari/NotoSansDevanagari%5Bwdth,wght%5D.ttf' -o .ci-artifacts/vid01/NotoSansDevanagari.ttf
curl -fsSL https://raw.githubusercontent.com/google/fonts/main/ofl/notosansdevanagari/OFL.txt -o .ci-artifacts/vid01/NotoSansDevanagari-OFL.txt
```

Run the following configure/build commands **inside** `.ci-artifacts/vid01/ffmpeg-8.0.1`, then return to the repository root:

```sh
./configure --disable-everything --disable-autodetect --disable-gpl --disable-nonfree --enable-ffmpeg --enable-ffprobe --enable-zlib --enable-protocol=file --enable-demuxer=image2,concat,wav,aiff,mov --enable-muxer=mp4,wav,image2 --enable-decoder=png,pcm_s16le,pcm_s16be,h264,mpeg4,aac --enable-encoder=png,mpeg4,aac,pcm_s16le --enable-filter=scale,format,fps,zoompan,fade,aresample,apad,atrim,anull,null,trim,concat
make -j4
```

From the repository root:

```sh
.ci-artifacts/vid01/venv/bin/cmake -S .ci-artifacts/vid01/whisper.cpp-1.9.5 -B .ci-artifacts/vid01/whisper-build -DGGML_METAL=OFF -DGGML_ACCELERATE=OFF -DWHISPER_BUILD_TESTS=OFF
.ci-artifacts/vid01/venv/bin/cmake --build .ci-artifacts/vid01/whisper-build --config Release -j4
node scripts/vid01-benchmark.mjs
```

The harness needs process timing/memory permissions on macOS; the sandbox denied `sysctl kern.clockrate`, so measurement was rerun with approved execution permissions. Local font configuration/cache are confined to the artifact directory. Overrides: `VID01_OUTPUT`, `VID01_FFMPEG`, `VID01_FFPROBE`, `VID01_WHISPER`, `VID01_MODEL`, `VID01_FONT`, `VID01_AUDIO`, `VID01_LANGUAGE`. Change fixtures/language explicitly and do not compare timings across hardware/model/build changes without recording them.

### Provenance hashes (SHA-256)

| Download                           | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| FFmpeg 8.0.1 source archive        | `05ee0b03119b45c0bdb4df654b96802e909e0a752f72e4fe3794f487229e5a41` |
| whisper.cpp v1.9.5 source archive  | `ff1a9053feb509ff9d7729703355541ae9690073a6b1c40eb692c962e0dc1720` |
| Multilingual tiny model            | `be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21` |
| Noto Sans Devanagari variable font | `14ec4af41f27482216d1c2229f417ff9b1425e1babb014e57d1d40d03229853e` |

Model/font URLs are mutable upstream locations: compare the recorded hashes when reproducing this measured profile rather than silently substituting changed bytes.

## Deliverables and gates

Validation: `node --check scripts/vid01-benchmark.mjs` and full `npm run check` passed: formatting, lint, typecheck, 41 test files / 211 tests, language evaluation, secret, bootstrap, architecture, Compose and CI checks. No browser tests were run. A portable copy of the measured report is retained in [`evidence/vid01-benchmark.json`](evidence/vid01-benchmark.json).

- Six Stitch video drafts: **product-approved**, 2026-11-14; individual license category explicitly confirmed.
- Local render/transcription capability: measured, with raw model timing defect retained.
- `benchmark.json`, 30/60-second MP4/WAV files, scene/extracted PNGs and Whisper JSON/SRT retained under `.ci-artifacts/vid01/`.
- Text decision/evidence retained here even if local generated files are later cleaned. No temporary files were deleted during this task.
- VID-01 can be marked implementation complete, not independently code-reviewed/QA-approved or production-ready. VID-02/03/04/05/06/07 remain separate work. No app/API restart or user data reset is needed for this task.
