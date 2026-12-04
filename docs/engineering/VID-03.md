# VID-03 — Deterministic diagrams and H.264 video rendering

**Date:** 2026-11-14 (Asia/Kolkata)

**Status:** Implementation evidence recorded; independent review and QA pending.

## Implementation and design reference

`@creator-pulse/video` is a reusable renderer package with `VideoRenderer.preview()` and `render()` ports. `apps/worker/src/video/renderer.ts` configures it for later queue integration. This task uses the SVG/FFmpeg alternative documented by VID-01, avoiding a browser/Remotion dependency while browser-related testing is excluded in this chat. It requires no Gemini, Groq, transcription service, paid voice or hosted video API.

The approved Stitch desktop preview screen `f2c649959b9a4698a617d4f736207f44` was retrieved through the Stitch connector, its screenshot downloaded through the authenticated file tool, and visually inspected before implementation. The renderer follows its Paper Canvas, Saffron diagrams and dark caption panel with large white Hindi text. It produces video content only, excluding the phone bezel, editor controls and illustrative claims/metrics in the screen. No app screen was redesigned. See `../design/DESIGN.md` for the recorded renderer profile.

## Templates, content and timing

- `saffron-v1` provides opening, steps, comparison, timeline and closing templates. Geometry is fixed SVG generated from validated enums/counts; callers cannot supply SVG, JavaScript, remote assets, fonts or shell arguments through scene data.
- `planScenes()` segments approved script text at grapheme boundaries. Its labels/title copy source fragments verbatim, without model calls, factual paraphrases, invented percentages or chart values. It rejects scripts exceeding the bounded scene capacity. Scene times are provisional evenly spaced visual beats, **not inferred speech/caption alignment**; use measured narration duration when available and review before export.
- Manifests must reference the approved script and owned narration/project, the supported schema/template version, and measured 30–60-second duration. Scenes must cover the whole recording continuously; captions must be ordered, non-overlapping and within audio bounds. Missing, unsupported or stale data is rejected rather than silently dropping audio/scenes.
- The same SVG geometry, text layout and PNG compositor serve preview and each exported frame. Animation changes diagram transform/opacity; the reduced-motion option freezes those changes. Video is 720×1280, 30 fps, H.264 yuv420p with AAC audio and fast-start MP4 layout.
- Text uses a bundled Noto Sans Devanagari font with SIL OFL notice. Pango shapes/wraps native glyphs and measures actual raster dimensions. Text reduces only to the documented minimum size, then fails with a shorten-label/caption message; it is never cropped or ellipsized. Safe margins separate title, diagram/labels and the caption panel.
- This initial font profile supports Latin and Devanagari (including Hindi/Bhojpuri-script text), with no speech-quality claim. Other scripts and emoji are explicitly rejected until their font profiles and fixtures are validated; do not claim all seven product languages are video-ready.

## Media execution and integration

The renderer checks narration size/SHA-256 against the immutable manifest, forces the WAV demuxer, probes actual PCM duration, then renders exactly `ceil(duration × 30)` frames. It maps the original audio explicitly and does not use `-shortest`, speech trimming or a shortened output duration. Output probing checks H.264/AAC, dimensions, pixel format, frame rate/count and audio/container duration. The smoke test additionally decodes the complete audio track to detect truncated endings; AAC priming/padding is disclosed in evidence.

FFmpeg/ffprobe receive a fixed executable and argument array with shell execution disabled. Only local file/pipe protocols are permitted; encoder choice is allowlisted. Missing encoders fail before frame generation. Subprocess output/deadlines are bounded, cancellation is supported, and owned temporary render files are removed on success or failure. Rendering returns bytes/digest and metadata for the VID-05 worker; it does not enqueue jobs, mutate a project/export record or consume script credits.

`VIDEO_FFMPEG_PATH`, `VIDEO_FFPROBE_PATH` and `VIDEO_H264_ENCODER` configure the worker adapter. Defaults are executable lookup plus `libopenh264`; macOS evidence uses `h264_videotoolbox`. Optional trusted deployment settings are `VIDEO_RENDER_WORK_ROOT` and `VIDEO_FONT_PATH`; one validated font path is used per rendering process. A private writable temporary Fontconfig cache is initialized automatically, avoiding host font/cache dependencies.

The worker image builds FFmpeg 8.0.1 and OpenH264 2.6.0 from checksum-verified source using `docker/video-toolchain.sh`. GPL/nonfree components and network protocols are disabled in that Linux build. Corresponding source archives, build recipe/configuration and license notices are retained under `/opt/video/source`. The macOS build uses the operating system's VideoToolbox H.264 encoder with GPL/nonfree disabled. [FFmpeg's licensing guidance](https://www.ffmpeg.org/legal.html) and the [OpenH264 source/license](https://github.com/cisco/openh264) are the upstream references; binary distribution must retain the provided provenance/notices.

## Reproduce and inspect

```sh
npm install
npm run typecheck
npx vitest run tests/vid03-renderer.test.ts
# Use your validated local tools; macOS examples:
VIDEO_FFMPEG_PATH=/absolute/path/ffmpeg VIDEO_FFPROBE_PATH=/absolute/path/ffprobe VIDEO_H264_ENCODER=h264_videotoolbox npm run vid03:smoke
# Linux toolchain build (no app deployment):
docker build --target video-tools -t creatorpulse-vid03-tools .
```

The default smoke paths reuse `.ci-artifacts/vid03/ffmpeg-8.0.1/{ffmpeg,ffprobe}`. It creates actual 30/60-second videos, preview PNGs, extracted encoded frames, manifests, decoded WAVs and `evidence.json` under `.ci-artifacts/vid03/`. The optional CLI argument `30` or `60` limits a run to one fixture. The fixture uses an audible synthetic tone and manually timed Hindi text, **not creator speech or successful transcription**. VID-04 must establish speech synchronization and regional-language quality separately.

For the local FFmpeg build, extract the VID-01 FFmpeg 8.0.1 source archive into `.ci-artifacts/vid03/` and run inside that source directory:

```sh
./configure --disable-everything --disable-autodetect --disable-gpl --disable-nonfree --enable-videotoolbox --enable-ffmpeg --enable-ffprobe --enable-zlib --enable-protocol=file,pipe --enable-demuxer=image2,concat,wav,mov --enable-muxer=mp4,wav,image2,null --enable-decoder=png,pcm_s16le,pcm_s24le,pcm_s32le,h264,aac --enable-encoder=png,h264_videotoolbox,aac,pcm_s16le --enable-filter=scale,format,fps,zoompan,aresample,anull,null,trim,concat
make -j4
```

Fixtures were rendered on Apple M1/arm64 with 16 GiB RAM. All five template frames were inspected locally, including a long Devanagari title and two-column comparison; no clipped text was observed. Encoded frame/preview mean absolute pixel error must remain below 8/255 in the smoke script. This is lossy H.264, not the illustrative "lossless export" claim in the design draft, and local timing is not a production SLA.

### Recorded results

The portable report is retained in [`evidence/vid03-render.json`](evidence/vid03-render.json), including media probes, frame comparisons, source/font hashes and the Linux worker result.

| Fixture             | Frames | MP4 bytes | Full smoke wall time       | Decoded audio                               |
| ------------------- | ------ | --------- | -------------------------- | ------------------------------------------- |
| macOS 30 sec        | 900    | 2,488,407 | 43.02 sec                  | 30.016 sec                                  |
| macOS 60 sec        | 1,800  | 4,771,921 | 39.29 sec                  | 60.032 sec                                  |
| Linux worker 30 sec | 900    | 900,384   | Not benchmarked separately | Output audio duration validated by renderer |

Smoke wall time includes preview generation, rendering, extraction/comparison and full audio decoding; concurrent local builds influenced these measurements. Small decoded-audio overruns are AAC padding, not truncated input. Linux was tested in the actual built worker image as its default non-root UID 100 with the bundled font and `libopenh264`; a separate CPU H.264 probe also passed. Both Docker targets (`video-tools`, `worker`) built successfully without starting application services.

Final validation: full `npm run check` passed (45 test files: 44 passed, one opt-in Mongo file skipped; 227 tests passed, one skipped), full `npm run build` passed, and actual macOS 30/60-second render smoke passed. Live Mongo evidence remains the separate VID-02 run; it is not claimed by this skipped test. The HTTP test helper now isolates request connections and uses small bodies for requests rejected by guards before upload buffering, avoiding client-side socket reuse/EPIPE failures under concurrent build load. No runtime authorization behavior was relaxed. No browser, accessibility or end-to-end UI evidence is claimed.

## Remaining release gates

VID-04 supplies real narration decoding/normalization, transcription and reviewed phrase timings. VID-05 supplies isolated queue dispatch, allowance reservations, expiry revalidation, durable status updates, physical retention/orphan cleanup and global disk/CPU limits. VID-06 connects the approved creator UI and Library actions. VID-07 requires the broader language, platform compatibility and browser/accessibility evidence. No API restart, Atlas mutation or customer data clearing is needed for VID-03, and none was performed.
