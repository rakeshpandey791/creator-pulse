import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import {
  narrationLanguage,
  videoObject,
  videoRevision,
  videoText,
  VIDEO_LIMITS,
  type SynthesisTake,
  type SynthesisOptions,
  type VideoMedia,
} from "@creator-pulse/contracts";
import {
  captionsFromCharacterAlignment,
  OfflineNarrationProcessor,
  type NarrationProcessor,
} from "@creator-pulse/video";
import {
  type NarrationSynthesizer,
  type SynthesisConfig,
  SynthesisProviderError,
} from "./elevenlabs.js";
import type { SynthesisLedger, SynthesisRecord } from "./synthesis-store.js";
import type { VideoStore } from "./video-store.js";
import type { MediaStorage } from "./media-storage.js";
import type { VideoService } from "./video.service.js";
const hash = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
const publicTake = (r: SynthesisRecord, now: number): SynthesisTake => ({
  id: r.id,
  status:
    r.status === "pending" && now - Date.parse(r.createdAt) > 90000
      ? "unknown"
      : r.status,
  createdAt: r.createdAt,
  message:
    r.status === "pending" && now - Date.parse(r.createdAt) > 90000
      ? "The voice response is unconfirmed. No automatic retry was made. Use My voice or explicitly generate a new take."
      : r.message,
  ...(r.media ? { media: r.media } : {}),
  ...(r.draft ? { draft: r.draft } : {}),
});
export class SynthesisService {
  constructor(
    private readonly videos: VideoService,
    private readonly store: VideoStore,
    private readonly storage: MediaStorage,
    private readonly ledger: SynthesisLedger,
    private readonly provider: NarrationSynthesizer,
    private readonly config: SynthesisConfig,
    private readonly processor: NarrationProcessor,
    private readonly now = () => new Date(),
  ) {}
  private allowed(owner: string) {
    return (
      this.config.enabled &&
      (this.config.license === "commercial" ||
        this.config.testOwners.includes(owner))
    );
  }
  async options(owner: string, projectId: string): Promise<SynthesisOptions> {
    const p = await this.videos.project(owner, projectId),
      s = await this.ledger.snapshot();
    const voices = this.config.voices.filter((v) =>
      v.languages.includes(narrationLanguage(p.script.language)),
    );
    const enabled = this.allowed(owner) && voices.length > 0;
    const providerQuota = enabled ? await this.provider.quota?.() : undefined;
    return {
      enabled,
      message: enabled
        ? this.config.license === "noncommercial_test"
          ? "Non-commercial testing only. ElevenLabs attribution is required; these takes are not licensed for monetized or client videos."
          : "AI voice uses a separate narration character allowance. Successful video exports have their own allowance."
        : voices.length && this.config.enabled
          ? "AI voice is not enabled for this account. You can record or upload your voice."
          : "AI voice is not configured for this language or environment. You can record or upload your voice.",
      voices: enabled ? voices : [],
      characters: Array.from(p.script.content).length,
      remainingCharacters:
        (this.config.enforceAppCharacterCaps ?? true)
          ? Math.max(
              0,
              Math.min(
                this.config.accountCap - s.total,
                this.config.creatorCap - (s.owners[owner] ?? 0),
              ),
            )
          : null,
      license: this.config.license,
      ...(providerQuota ? { providerQuota } : {}),
      takes: s.records
        .filter(
          (r) =>
            r.owner === owner &&
            r.projectId === projectId &&
            (!r.media || r.media.expiresAt > this.now().toISOString()),
        )
        .slice(-12)
        .reverse()
        .map((r) => publicTake(r, this.now().getTime())),
    };
  }
  async generate(
    owner: string,
    projectId: string,
    input: unknown,
  ): Promise<SynthesisTake> {
    const p = await this.videos.project(owner, projectId);
    let value: Record<string, unknown>;
    try {
      value = videoObject(input, [
        "schemaVersion",
        "expectedRevision",
        "idempotencyKey",
        "voiceId",
        "speed",
        "consent",
        "regenerate",
      ]);
      if (
        value.schemaVersion !== 1 ||
        value.consent !== true ||
        (value.regenerate !== undefined && value.regenerate !== true)
      )
        throw Error("Confirm sending the approved script to ElevenLabs");
      videoRevision(value.expectedRevision);
      videoText(value.voiceId, 80, "voice");
      if (
        typeof value.idempotencyKey !== "string" ||
        !/^[a-zA-Z0-9_-]{8,100}$/.test(value.idempotencyKey)
      )
        throw Error("Invalid narration request key");
      if (
        ![0.9, 1, 1.1].includes(Number(value.speed)) ||
        typeof value.speed !== "number"
      )
        throw Error("Choose a supported narration pace");
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : "Invalid narration request",
      );
    }
    if (!this.allowed(owner))
      throw new ServiceUnavailableException(
        "AI voice is not enabled. Record or upload your voice instead.",
      );
    const voice = this.config.voices.find(
      (v) =>
        v.id === value.voiceId &&
        v.languages.includes(narrationLanguage(p.script.language)),
    );
    if (!voice)
      throw new BadRequestException(
        "Choose a voice available for your script language",
      );
    const characters = Array.from(p.script.content).length;
    if (characters > 2500)
      throw new BadRequestException(
        "Shorten the approved script before generating 30–60-second narration",
      );
    const synthesisHash = hash(
      JSON.stringify([
        owner,
        projectId,
        p.scriptRevisionId,
        p.script.sourceHash,
        p.script.content,
        voice.id,
        this.config.modelId,
        this.config.license,
        hash(this.config.apiKey),
        value.speed,
        0.5,
        0.75,
      ]),
    );
    const requestHash = value.regenerate
      ? hash(`${synthesisHash}|${value.idempotencyKey}`)
      : synthesisHash;
    const reservation = await this.ledger.atomic((s) => {
      const sameKey = s.records.find(
        (r) =>
          r.owner === owner &&
          r.projectId === projectId &&
          r.requestKey === value.idempotencyKey,
      );
      if (sameKey) {
        if (sameKey.hash !== requestHash)
          throw new ConflictException(
            "This narration request key was already used with different settings",
          );
        return { record: sameKey, fresh: false };
      }
      const cached = s.records.find(
        (r) =>
          r.owner === owner &&
          r.projectId === projectId &&
          r.hash === requestHash &&
          (!r.media || r.media.expiresAt > this.now().toISOString()),
      );
      if (cached) return { record: cached, fresh: false };
      if (value.expectedRevision !== p.revision)
        throw new ConflictException(
          "Your video changed. Reload before generating a voice.",
        );
      if (
        s.records.some(
          (r) =>
            r.owner === owner &&
            r.status === "pending" &&
            this.now().getTime() - Date.parse(r.createdAt) < 90000,
        )
      )
        throw new ConflictException(
          "Your voice is already being prepared. Check saved takes before generating again.",
        );
      if (
        (this.config.enforceAppCharacterCaps ?? true) &&
        (s.total + characters > this.config.accountCap ||
          (s.owners[owner] ?? 0) + characters > this.config.creatorCap)
      )
        throw new BadRequestException(
          "Your AI voice character allowance is exhausted. Use My voice; your script is safe.",
        );
      if (s.records.length >= 500)
        throw new ServiceUnavailableException(
          "AI voice pilot capacity is full. Use My voice.",
        );
      const r: SynthesisRecord = {
        id: randomUUID(),
        status: "pending",
        createdAt: this.now().toISOString(),
        message: "Generating narration and synchronizing captions…",
        owner,
        projectId,
        hash: requestHash,
        requestKey: value.idempotencyKey as string,
        characters,
        reserved: true,
        provenance: {
          source: "elevenlabs",
          voiceId: voice.id,
          modelId: this.config.modelId,
          speed: value.speed as number,
          scriptRevisionId: p.scriptRevisionId,
          sourceHash: p.script.sourceHash,
          synthesisHash,
          timing: "manual",
          license: this.config.license as "commercial" | "noncommercial_test",
        },
      };
      s.records.push(r);
      s.total += characters;
      s.owners[owner] = (s.owners[owner] ?? 0) + characters;
      return { record: r, fresh: true };
    });
    if (!reservation.fresh)
      return publicTake(reservation.record, this.now().getTime());
    const r = reservation.record;
    let key: string | undefined;
    let mediaInserted = false;
    try {
      const audio = await this.provider.synthesize(
        p.script.content,
        voice.id,
        value.speed as number,
      );
      const processed = await this.processor.process({
        bytes: audio.bytes,
        mimeType: "audio/mpeg",
        language: p.script.language,
        expectedDurationSeconds: p.script.durationSeconds,
        acceptMeasuredDuration: true,
      });
      let draft = processed.draft,
        timing: "manual" | "transcription" | "provider_characters" =
          draft.mode === "automatic" ? "transcription" : "manual";
      try {
        draft = captionsFromCharacterAlignment(
          audio.alignment,
          p.script.content,
          p.script.language,
          processed.analysis.durationSeconds,
        );
        timing = "provider_characters";
      } catch {
        /* Keep the existing local/manual fallback; never label estimated timing as verified. */
      }
      await this.videos.project(owner, projectId);
      key = await this.storage.put(processed.wav, undefined, {
        owner,
        project: projectId,
        kind: "narration",
        mimeType: "audio/wav",
      });
      const location = await this.storage.location?.(key);
      const media: VideoMedia = {
        _id: randomUUID(),
        schemaVersion: 1,
        creatorId: owner,
        projectId,
        kind: "narration",
        storageKey: key,
        ...(location?.backend === "r2" ? { storageLocation: location } : {}),
        mimeType: "audio/wav",
        bytes: processed.wav.length,
        sha256: processed.sha256,
        durationSeconds: processed.analysis.durationSeconds,
        createdAt: this.now().toISOString(),
        expiresAt: new Date(
          this.now().getTime() + VIDEO_LIMITS.retentionDays * 86400000,
        ).toISOString(),
        synthesis: { ...r.provenance, timing },
      };
      await this.store.insertMedia(media);
      mediaInserted = true;
      const {
        storageKey: _private,
        storageLocation: _location,
        ...safe
      } = media;
      void _private;
      void _location;
      const done = await this.ledger.atomic((s) => {
        const take = s.records.find((t) => t.id === r.id);
        if (!take)
          throw new ConflictException(
            "This video is no longer available. No new voice request was started.",
          );
        Object.assign(take, {
          status: "ready",
          message:
            "Listen to this AI voice before using it. Review pronunciation and captions.",
          media: safe,
          draft,
          provenance: media.synthesis,
        });
        return take;
      });
      return publicTake(done, this.now().getTime());
    } catch (e) {
      if (key && !mediaInserted) await this.storage.remove(key);
      // Retain the reservation after an ambiguous response or processing failure. Credits may be spent.
      const uncertain = !(e instanceof SynthesisProviderError) || e.uncertain;
      const message =
        e instanceof SynthesisProviderError
          ? e.message
          : e instanceof Error && /recording|seconds|script/i.test(e.message)
            ? `${e.message} This attempt may already have used narration characters.`
            : "Narration could not be prepared. Characters may have been used. Your previous recording is safe; use My voice or deliberately generate a new take.";
      const failed = await this.ledger.atomic((s) => {
        const take = s.records.find((t) => t.id === r.id);
        if (!take)
          throw new ConflictException(
            "This video is no longer available. No new voice request was started.",
          );
        take.status =
          e instanceof SynthesisProviderError && e.uncertain
            ? "unknown"
            : "failed";
        take.message = message;
        if (!uncertain && take.reserved) {
          s.total -= characters;
          s.owners[owner] = (s.owners[owner] ?? 0) - characters;
          take.reserved = false;
        }
        return take;
      });
      // A persisted media record is retained for normal expiry if final publication failed.
      return publicTake(failed, this.now().getTime());
    }
  }
}
export function localSynthesisProcessor() {
  return new OfflineNarrationProcessor(
    {
      ffmpeg: process.env.VIDEO_FFMPEG_PATH ?? "ffmpeg",
      ffprobe: process.env.VIDEO_FFPROBE_PATH ?? "ffprobe",
      whisper: "",
      modelPath: "",
    },
    {
      transcribe: async () => {
        throw Error(
          "Review manual captions when provider timing is unavailable",
        );
      },
    },
  );
}
