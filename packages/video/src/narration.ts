import { createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  stat,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  narrationCapability,
  type NarrationMime,
  type NarrationAnalysis,
  type CaptionDraft,
} from "@creator-pulse/contracts";
import { mediaProcess } from "./process.js";
import { captionDraftFromWhisper, manualDraft } from "./captions.js";

export type NarrationRequest = {
  acceptMeasuredDuration?: boolean;
  bytes: Buffer;
  mimeType: NarrationMime;
  language: string;
  expectedDurationSeconds: number;
};
export type ProcessedNarration = {
  wav: Buffer;
  sha256: string;
  analysis: NarrationAnalysis;
  draft: CaptionDraft;
  processorVersion: "narration-v1";
};
export interface NarrationProcessor {
  process(input: NarrationRequest): Promise<ProcessedNarration>;
}
// Only deliberate user-correctable validation messages may reach the job response.
export class NarrationInputError extends Error {}
export type NarrationOptions = {
  ffmpeg: string;
  ffprobe: string;
  whisper: string;
  modelPath: string;
  workRoot?: string;
  signal?: AbortSignal;
  onPhase?: (phase: "normalizing" | "transcribing" | "review_required") => void;
};
export interface PhraseTranscriber {
  transcribe(wavPath: string, outputPrefix: string): Promise<unknown>;
}

export class LocalWhisperTranscriber implements PhraseTranscriber {
  constructor(private readonly options: NarrationOptions) {}
  async transcribe(wavPath: string, outputPrefix: string) {
    await stat(this.options.modelPath);
    await mediaProcess(
      this.options.whisper,
      [
        "-m",
        resolve(this.options.modelPath),
        "-f",
        wavPath,
        "-l",
        "auto",
        "-ml",
        "80",
        "-sow",
        "-t",
        "4",
        "-ng",
        "-oj",
        "-of",
        outputPrefix,
      ],
      this.options.signal,
      120000,
    );
    const path = `${outputPrefix}.json`;
    if ((await stat(path)).size > 1024 * 1024)
      throw new Error("Transcription output exceeds the pilot limit");
    return JSON.parse(await readFile(path, "utf8"));
  }
}

export function narrationDemuxer(bytes: Buffer, mimeType: string): string {
  mimeType =
    typeof mimeType === "string"
      ? mimeType.split(";")[0]!.trim().toLowerCase()
      : "";
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length < 12 ||
    bytes.length > 10 * 1024 * 1024
  )
    throw new Error("Upload an audio recording up to 10 MiB");
  if (
    mimeType === "audio/wav" &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WAVE"
  )
    return "wav";
  if (
    mimeType === "audio/webm" &&
    bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  )
    return "matroska";
  if (mimeType === "audio/mp4" && bytes.toString("ascii", 4, 8) === "ftyp")
    return "mov";
  if (
    mimeType === "audio/mpeg" &&
    (bytes.toString("ascii", 0, 3) === "ID3" ||
      (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0))
  )
    return "mp3";
  throw new Error(
    "Choose a valid WAV, WebM audio, M4A or MP3 recording. The file content must match its format.",
  );
}

export function analyzeNormalizedWav(bytes: Buffer): NarrationAnalysis {
  if (
    bytes.length < 44 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WAVE" ||
    bytes.readUInt32LE(4) + 8 !== bytes.length
  )
    throw new Error("Invalid normalized recording");
  let offset = 12;
  let pcm: Buffer | undefined;
  let format = false;
  while (offset + 8 <= bytes.length) {
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const tag = bytes.toString("ascii", offset, offset + 4);
    if (start + size > bytes.length)
      throw new Error("Truncated normalized recording");
    if (tag === "fmt ") {
      if (
        format ||
        size < 16 ||
        bytes.readUInt16LE(start) !== 1 ||
        bytes.readUInt16LE(start + 2) !== 1 ||
        bytes.readUInt32LE(start + 4) !== 16000 ||
        bytes.readUInt32LE(start + 8) !== 32000 ||
        bytes.readUInt16LE(start + 12) !== 2 ||
        bytes.readUInt16LE(start + 14) !== 16
      )
        throw new Error("Expected mono 16 kHz PCM16 audio");
      format = true;
    }
    if (tag === "data") {
      if (pcm) throw new Error("Duplicate normalized audio data");
      pcm = bytes.subarray(start, start + size);
    }
    offset = start + size + (size % 2);
  }
  if (!format || !pcm?.length || pcm.length % 2 || offset !== bytes.length)
    throw new Error("Invalid normalized audio data");
  const samples = pcm.length / 2;
  let square = 0;
  let peak = 0;
  let crossings = 0;
  let active = 0;
  let windowSquare = 0;
  let previous = 0;
  for (let index = 0; index < samples; index++) {
    const sample = pcm.readInt16LE(index * 2) / 32768;
    square += sample * sample;
    windowSquare += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
    if (index && sample < 0 !== previous < 0) crossings++;
    previous = sample;
    if ((index + 1) % 320 === 0) {
      if (Math.sqrt(windowSquare / 320) > 0.006) active++;
      windowSquare = 0;
    }
  }
  return {
    durationSeconds: samples / 16000,
    sampleRate: 16000,
    channels: 1,
    rms: Math.sqrt(square / samples),
    peak,
    activeWindowRatio: active / Math.max(1, Math.floor(samples / 320)),
    zeroCrossingRate: crossings / samples,
  };
}

export class OfflineNarrationProcessor implements NarrationProcessor {
  private readonly transcriber: PhraseTranscriber;
  constructor(
    private readonly options: NarrationOptions,
    transcriber?: PhraseTranscriber,
  ) {
    this.transcriber = transcriber ?? new LocalWhisperTranscriber(options);
  }
  async process(input: NarrationRequest): Promise<ProcessedNarration> {
    const format = narrationDemuxer(input.bytes, input.mimeType);
    if (
      !Number.isFinite(input.expectedDurationSeconds) ||
      input.expectedDurationSeconds < 30 ||
      input.expectedDurationSeconds > 60
    )
      throw new Error("Choose a 30–60-second script before recording");
    if (typeof input.language !== "string" || input.language.length > 80)
      throw new Error("Invalid recording language");
    const root = resolve(this.options.workRoot ?? tmpdir());
    await mkdir(root, { recursive: true });
    const directory = await mkdtemp(join(root, "creatorpulse-narration-"));
    try {
      this.options.signal?.throwIfAborted();
      this.options.onPhase?.("normalizing");
      const source = join(directory, "source.audio");
      const target = join(directory, "normalized.wav");
      await writeFile(source, input.bytes, { mode: 0o600 });
      const sourceArgs = [
        "-protocol_whitelist",
        "file,pipe",
        "-f",
        format,
        ...(format === "mov" ? ["-enable_drefs", "0"] : []),
      ];
      const probe = JSON.parse(
        await mediaProcess(
          this.options.ffprobe,
          [
            "-v",
            "error",
            ...sourceArgs,
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            source,
          ],
          this.options.signal,
          15000,
        ),
      ) as {
        streams?: Array<{ codec_type: string; channels?: number }>;
        format?: { duration?: string };
      };
      if (
        probe.streams?.length !== 1 ||
        probe.streams[0]?.codec_type !== "audio" ||
        !probe.streams[0].channels ||
        probe.streams[0].channels > 2
      )
        throw new Error(
          "Upload an audio-only mono or stereo recording, without video or additional tracks",
        );
      const declared = Number(probe.format?.duration);
      if (Number.isFinite(declared) && (declared < 30 || declared > 60.1))
        throw new NarrationInputError(
          input.acceptMeasuredDuration
            ? `AI narration is ${declared.toFixed(1)} seconds; videos need 30–60 seconds. ${declared > 60 ? "Shorten" : "Expand"} the approved script before creating a new take. No audio was cut.`
            : "Your recording must be 30–60 seconds. Re-record it or change the script length; audio will not be trimmed.",
        );
      await mediaProcess(
        this.options.ffmpeg,
        [
          "-y",
          "-v",
          "error",
          ...sourceArgs,
          "-i",
          source,
          "-map",
          "0:a:0",
          "-map_metadata",
          "-1",
          "-ac",
          "1",
          "-ar",
          "16000",
          "-c:a",
          "pcm_s16le",
          "-fs",
          "2400000",
          target,
        ],
        this.options.signal,
        30000,
      );
      if ((await stat(target)).size >= 2390000)
        throw new Error(
          "The decoded recording is too long. Re-record it; no truncated recording was accepted.",
        );
      const wav = await readFile(target);
      const analysis = analyzeNormalizedWav(wav);
      if (
        analysis.durationSeconds < 30 ||
        analysis.durationSeconds > 60 ||
        (!input.acceptMeasuredDuration &&
          Math.abs(analysis.durationSeconds - input.expectedDurationSeconds) >
            2)
      )
        throw new NarrationInputError(
          input.acceptMeasuredDuration
            ? `AI narration is ${analysis.durationSeconds.toFixed(1)} seconds; videos need 30–60 seconds. Adjust the approved script before creating a new take. No audio was cut.`
            : `Your recording is ${analysis.durationSeconds.toFixed(1)} seconds; your script is ${input.expectedDurationSeconds} seconds. Record 30–60 seconds and match the script within 2 seconds. Your audio was not shortened.`,
        );
      let draft: CaptionDraft;
      if (narrationCapability(input.language).mode === "manual")
        draft = manualDraft(input.language, "unsupported_language");
      else if (analysis.rms < 0.003 || analysis.activeWindowRatio < 0.04)
        draft = manualDraft(input.language, "silence");
      else if (
        analysis.zeroCrossingRate > 0.35 &&
        analysis.activeWindowRatio > 0.8
      )
        draft = manualDraft(input.language, "noisy_audio");
      else {
        this.options.onPhase?.("transcribing");
        try {
          draft = captionDraftFromWhisper(
            await this.transcriber.transcribe(
              target,
              join(directory, "transcript"),
            ),
            input.language,
            analysis.durationSeconds,
          );
        } catch {
          this.options.signal?.throwIfAborted();
          draft = manualDraft(input.language, "transcriber_unavailable");
        }
      }
      if (analysis.peak > 0.98)
        draft.warnings.push(
          "The recording may be clipped. Listen back and re-record if words are distorted.",
        );
      this.options.onPhase?.("review_required");
      return {
        wav,
        sha256: createHash("sha256").update(wav).digest("hex"),
        analysis,
        draft,
        processorVersion: "narration-v1",
      };
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
