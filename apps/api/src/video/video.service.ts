import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import {
  VIDEO_LIMITS,
  EDITORIAL_VIDEO_STYLE,
  VIDEO_TEMPLATE_VERSIONS,
  isEditorialVideoStyle,
  videoObject,
  videoVersion,
  videoId,
  videoScriptAssetId,
  videoText,
  videoRevision,
  validateVideoTimeline,
  storyboardTimeline,
  repairStoryboardVisuals,
  illustratedStoryboard,
  type VideoProject,
  type VideoMedia,
  type VideoMediaResponse,
  type VideoScriptRevision,
  type VideoExport,
  type VideoExportResponse,
  type VideoWorkspace,
} from "@creator-pulse/contracts";
import { planScenes, SvgFfmpegVideoRenderer } from "@creator-pulse/video";
import type { GenerationStore } from "../generation/generation.service.js";
import type { VideoStore } from "./video-store.js";
import { inspectNarration, type MediaStorage } from "./media-storage.js";
import type { StoryboardPlanner } from "./storyboard-planner.js";

const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
function parse<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    throw new BadRequestException(
      error instanceof Error ? error.message : "Invalid video request",
    );
  }
}
function publicMedia(media: VideoMedia): VideoMediaResponse {
  const { storageKey: _key, storageLocation: _location, ...result } = media;
  void _key;
  void _location;
  return result;
}
function publicExport(value: VideoExport): VideoExportResponse {
  return {
    ...value,
    manifest: {
      ...value.manifest,
      narration: publicMedia(value.manifest.narration),
    },
  };
}

export class VideoService {
  constructor(
    private readonly store: VideoStore,
    private readonly generations: GenerationStore,
    private readonly storage: MediaStorage,
    private readonly now = () => new Date(),
    private readonly planner?: StoryboardPlanner,
  ) {}

  async approveScript(
    owner: string,
    input: unknown,
  ): Promise<VideoScriptRevision> {
    const data = parse(() => {
      const value = videoObject(input, [
        "schemaVersion",
        "generationId",
        "assetId",
        "content",
        "approved",
      ]);
      videoVersion(value.schemaVersion);
      if (value.approved !== true)
        throw new Error(
          "Review and approve the script before creating a video",
        );
      const generationId = videoId(value.generationId);
      return {
        generationId,
        assetId: videoScriptAssetId(value.assetId, generationId),
        content: videoText(value.content, 12000, "script"),
      };
    });
    const operation = await this.generations.findOperation(
      owner,
      data.generationId,
    );
    if (
      !operation ||
      operation.creatorId !== owner ||
      operation.status !== "succeeded"
    )
      throw new NotFoundException("Completed script not found");
    const assets = await this.generations.listAssets(owner, operation._id);
    const asset = assets.find(
      (item) =>
        item._id === data.assetId &&
        item.creatorId === owner &&
        item.assetType === "script" &&
        !("deletedAt" in item && item.deletedAt) &&
        item.ideaId === operation.ideaId &&
        operation.resultAssetIds.includes(item._id),
    );
    if (!asset || !(await this.generations.findIdea(owner, operation.ideaId)))
      throw new NotFoundException("Saved script source not found");
    const durationSeconds = operation.request.durationSeconds;
    if (
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 30 ||
      durationSeconds > 60
    )
      throw new BadRequestException("Video scripts must be 30–60 seconds");
    const revision: VideoScriptRevision = {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: owner,
      ideaId: operation.ideaId,
      generationId: operation._id,
      assetId: asset._id,
      sourceHash: hash(asset.content),
      content: data.content,
      language: operation.languageId,
      durationSeconds,
      approvedAt: this.now().toISOString(),
    };
    await this.store.insertScript(revision);
    return revision;
  }
  async createProject(owner: string, input: unknown): Promise<VideoProject> {
    const request = parse(() => {
      const value = videoObject(input, [
        "schemaVersion",
        "scriptRevisionId",
        "idempotencyKey",
      ]);
      videoVersion(value.schemaVersion);
      return {
        id: videoId(value.scriptRevisionId),
        projectId:
          value.idempotencyKey === undefined
            ? randomUUID()
            : videoId(value.idempotencyKey),
      };
    });
    const id = request.id;
    const script = await this.store.script(owner, id);
    if (!script)
      throw new NotFoundException("Approved script revision not found");
    const existing = await this.store.project(owner, request.projectId);
    if (existing) {
      if (existing.scriptRevisionId !== id)
        throw new ConflictException(
          "This request belongs to another approved script",
        );
      return existing;
    }
    const now = this.now().toISOString();
    const planned = await this.planner?.plan(owner, script);
    const storyboard = planned
      ? illustratedStoryboard(planned, script.content)
      : undefined;
    const project: VideoProject = {
      _id: request.projectId,
      schemaVersion: 1,
      creatorId: owner,
      scriptRevisionId: id,
      script,
      revision: 1,
      templateVersion: storyboard ? EDITORIAL_VIDEO_STYLE : "saffron-v1",
      ...(storyboard ? { storyboard } : {}),
      scenes: parse(() =>
        storyboard
          ? storyboardTimeline(
              storyboard,
              script.content,
              script.durationSeconds,
            ).scenes
          : planScenes(script),
      ),
      captions: [],
      narrationMediaId: null,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await this.store.insertProject(project);
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === 11000
      ))
        throw error;
      const raced = await this.store.project(owner, request.projectId);
      if (!raced || raced.scriptRevisionId !== id)
        throw new ConflictException("This video request key is already in use");
    }
    return (await this.store.project(owner, request.projectId))!;
  }
  async project(owner: string, id: string) {
    parse(() => videoId(id));
    const project = await this.store.project(owner, id);
    if (!project) throw new NotFoundException("Video project not found");
    return project;
  }
  async workspace(owner: string, id: string): Promise<VideoWorkspace> {
    const project = await this.project(owner, id);
    const narration = project.narrationMediaId
      ? await this.store.media(owner, id, project.narrationMediaId)
      : null;
    const exports = await this.store.projectExports(owner, id);
    const media = await Promise.all(
      exports.map((item) =>
        item.outputMediaId
          ? this.store.media(owner, id, item.outputMediaId)
          : null,
      ),
    );
    return {
      project,
      exports: exports.map(({ manifest, ...item }) => ({
        ...item,
        captionSource: manifest.project.script.content,
        ...(manifest.narration.synthesis?.license === "noncommercial_test"
          ? { nonCommercialNarration: true as const }
          : {}),
      })),
      exportMedia: media
        .filter((item): item is VideoMedia =>
          Boolean(item && item.expiresAt > this.now().toISOString()),
        )
        .map(publicMedia),
      narration:
        narration && narration.expiresAt > this.now().toISOString()
          ? publicMedia(narration)
          : null,
      jobs: [],
      processingEnabled: false,
    };
  }
  async list(owner: string, cursor?: string) {
    const after = cursor
      ? parse(() => {
          if (cursor.length > 300)
            throw new Error("Invalid video page reference");
          const value = videoObject(
            JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
            ["createdAt", "id"],
          );
          if (
            typeof value.createdAt !== "string" ||
            new Date(value.createdAt).toISOString() !== value.createdAt
          )
            throw new Error("Invalid video page reference");
          return { createdAt: value.createdAt, id: videoId(value.id) };
        })
      : undefined;
    const projects = await this.store.projectsPage(owner, after);
    return {
      items: await Promise.all(
        projects
          .slice(0, 20)
          .map((project) => this.workspace(owner, project._id)),
      ),
      nextCursor:
        projects.length > 20
          ? Buffer.from(
              JSON.stringify({
                id: projects[19]!._id,
                createdAt: projects[19]!.createdAt,
              }),
            ).toString("base64url")
          : null,
    };
  }
  async preview(
    owner: string,
    id: string,
    revision: number,
    time: number,
    foreground = false,
  ) {
    const project = await this.project(owner, id);
    if (revision !== project.revision)
      throw new ConflictException(
        "Your preview changed. Save or reload your edits.",
      );
    if (!project.narrationMediaId)
      throw new BadRequestException("Add your recording before previewing");
    const narration = await this.media(owner, id, project.narrationMediaId);
    try {
      const renderer = new SvgFfmpegVideoRenderer({
        ffmpeg: "ffmpeg",
        ffprobe: "ffprobe",
        encoder: "libopenh264",
        reducedMotion: project.templateVersion === "saffron-v1",
      });
      const manifest = {
        project,
        narration,
        width: 720 as const,
        height: 1280 as const,
        fps: 30 as const,
      };
      return await (foreground
        ? renderer.previewForeground(manifest, time)
        : renderer.preview(manifest, time));
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : "The preview could not be drawn",
      );
    }
  }
  private async media(owner: string, projectId: string, id: string) {
    parse(() => videoId(id));
    const media = await this.store.media(owner, projectId, id);
    if (!media) throw new NotFoundException("Video media not found");
    if (media.expiresAt <= this.now().toISOString())
      throw new GoneException(
        "This recording or video has expired. Upload a new recording.",
      );
    return media;
  }
  async updateProject(owner: string, id: string, input: unknown) {
    const project = await this.project(owner, id);
    const data = parse(() => {
      const value = videoObject(input, [
        "schemaVersion",
        "expectedRevision",
        "scenes",
        "captions",
        "narrationMediaId",
        "templateVersion",
        "refreshVisuals",
      ]);
      videoVersion(value.schemaVersion);
      if (
        value.refreshVisuals !== undefined &&
        (value.refreshVisuals !== true || !project.storyboard)
      )
        throw Error("Invalid visual refresh request");
      const requestedStyle = VIDEO_TEMPLATE_VERSIONS.find(
        (version) => version === value.templateVersion,
      );
      if (
        value.templateVersion !== undefined &&
        (!requestedStyle ||
          requestedStyle === "saffron-v1" ||
          !project.storyboard)
      )
        throw new Error(
          "Create a new video from your script to prepare updated visuals",
        );
      if (
        requestedStyle &&
        VIDEO_TEMPLATE_VERSIONS.indexOf(requestedStyle) <
          VIDEO_TEMPLATE_VERSIONS.indexOf(project.templateVersion)
      )
        throw new Error(
          "Updated illustrated videos cannot be downgraded to the previous visual style",
        );
      return {
        refreshVisuals: value.refreshVisuals === true,
        templateVersion: requestedStyle ?? project.templateVersion,
        expectedRevision: videoRevision(value.expectedRevision),
        narrationMediaId:
          value.narrationMediaId === null
            ? null
            : videoId(value.narrationMediaId),
        scenes: value.scenes,
        captions: value.captions,
      };
    });
    if (data.expectedRevision !== project.revision)
      throw new ConflictException(
        "The video changed. Reload before saving your edits.",
      );
    let duration = project.script.durationSeconds;
    if (data.narrationMediaId) {
      const media = await this.media(owner, id, data.narrationMediaId);
      if (media.kind !== "narration")
        throw new BadRequestException("Choose a narration recording");
      duration = media.durationSeconds;
    }
    const timeline = parse(() =>
      validateVideoTimeline(data.scenes, data.captions, duration),
    );
    const board =
      data.refreshVisuals && project.storyboard
        ? isEditorialVideoStyle(data.templateVersion)
          ? illustratedStoryboard(project.storyboard, project.script.content)
          : repairStoryboardVisuals(project.storyboard, project.script.content)
        : project.storyboard;
    if (data.refreshVisuals && board) {
      board.cacheKey = hash(
        `${board.cacheKey}|visual-refresh|${data.templateVersion}`,
      );
      timeline.scenes = timeline.scenes.map((scene) => {
        const encodedId = /^story-(\d+)$/u.exec(scene.id);
        const index = encodedId
          ? Number(encodedId[1]) - 1
          : project.storyboard!.beats.findIndex(
              (beat) => beat.title === scene.title,
            );
        if (!board.beats[index]) return scene;
        const previous = project.storyboard!.beats[index]!,
          fixed = board.beats[index]!;
        return {
          ...scene,
          template:
            scene.template === previous.template
              ? fixed.template
              : scene.template,
          labels:
            !scene.labels.length ||
            JSON.stringify(scene.labels) === JSON.stringify(previous.labels)
              ? fixed.labels
              : scene.labels,
        };
      });
    }
    const updated = {
      ...project,
      ...(board ? { storyboard: board } : {}),
      ...timeline,
      templateVersion: data.templateVersion,
      narrationMediaId: data.narrationMediaId,
      revision: project.revision + 1,
      updatedAt: this.now().toISOString(),
    };
    if (project.storyboard) {
      const verified = data.narrationMediaId
        ? await this.store.narrationCaptions(owner, id, data.narrationMediaId)
        : [];
      const captionKey = (list: typeof verified) =>
        JSON.stringify(list.map((c) => [c.id, c.start, c.end, c.text]));
      const trusted = captionKey(verified) === captionKey(timeline.captions);
      const aligned = storyboardTimeline(
        board!,
        project.script.content,
        duration,
        trusted ? verified : [],
      );
      const sceneKey = (list: typeof aligned.scenes) =>
        JSON.stringify(
          list.map((s) => [
            s.id,
            s.template,
            s.title,
            s.labels,
            s.start,
            s.end,
          ]),
        );
      const same = sceneKey(aligned.scenes) === sceneKey(timeline.scenes);
      const narration = data.narrationMediaId
        ? await this.media(owner, id, data.narrationMediaId)
        : null;
      updated.storyboard = {
        ...board!,
        timing: same ? aligned.timing : "custom",
        phraseRefs: same ? aligned.phraseRefs : [],
        narrationHash: narration?.sha256 ?? null,
      };
    }
    if (!(await this.store.replaceProject(updated, data.expectedRevision)))
      throw new ConflictException(
        "The video changed. Reload before saving your edits.",
      );
    return updated;
  }
  async uploadNarration(
    owner: string,
    projectId: string,
    bytes: Buffer,
    mimeType: string,
  ): Promise<VideoMediaResponse> {
    const project = await this.project(owner, projectId);
    const measured = inspectNarration(bytes, mimeType);
    if (Math.abs(measured.durationSeconds - project.script.durationSeconds) > 2)
      throw new BadRequestException(
        "The recording does not match your script length. Re-record or approve a script with the correct duration (within 2 seconds).",
      );
    const key = await this.storage.put(bytes, undefined, {
      owner,
      project: projectId,
      kind: "narration",
      mimeType: "audio/wav",
    });
    const location = await this.storage.location?.(key);
    const now = this.now();
    const media: VideoMedia = {
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: owner,
      projectId,
      kind: "narration",
      storageKey: key,
      ...(location?.backend === "r2" ? { storageLocation: location } : {}),
      mimeType: "audio/wav",
      bytes: bytes.length,
      ...measured,
      createdAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + VIDEO_LIMITS.retentionDays * 86400000,
      ).toISOString(),
    };
    try {
      await this.store.insertMedia(media);
    } catch (error) {
      await this.storage.remove(key);
      throw error;
    }
    return publicMedia(media);
  }
  async download(owner: string, projectId: string, mediaId: string) {
    await this.project(owner, projectId);
    const media = await this.media(owner, projectId, mediaId);
    return this.readMedia(media);
  }
  private async accessForMedia(media: VideoMedia) {
    if (!media.storageLocation || media.storageLocation.backend === "local")
      return { kind: "local" as const };
    if (!this.storage.signedRead)
      throw new ServiceUnavailableException(
        "Video playback is temporarily unavailable.",
      );
    try {
      return { kind: "r2" as const, ...(await this.storage.signedRead(media)) };
    } catch {
      throw new ServiceUnavailableException(
        "Video playback is temporarily unavailable.",
      );
    }
  }
  async mediaAccess(owner: string, projectId: string, mediaId: string) {
    await this.project(owner, projectId);
    return this.accessForMedia(await this.media(owner, projectId, mediaId));
  }
  private async readMedia(media: VideoMedia) {
    let bytes: Buffer;
    try {
      bytes = await this.storage.read(
        media.storageKey,
        media.storageLocation ?? { backend: "local" },
      );
    } catch {
      throw new GoneException(
        "The media file is no longer available. Upload a new recording or export again.",
      );
    }
    if (bytes.length !== media.bytes || hash(bytes) !== media.sha256)
      throw new GoneException(
        "The media file failed verification. Upload a new recording or export again.",
      );
    return {
      bytes,
      mimeType: media.mimeType,
      filename: `${media.kind}-${media._id}.${media.kind === "narration" ? "wav" : "mp4"}`,
    };
  }
  async prepareExport(
    owner: string,
    projectId: string,
    input: unknown,
  ): Promise<VideoExportResponse> {
    const project = await this.project(owner, projectId);
    const data = parse(() => {
      const value = videoObject(input, [
        "schemaVersion",
        "expectedRevision",
        "idempotencyKey",
      ]);
      videoVersion(value.schemaVersion);
      const key = videoText(value.idempotencyKey, 100, "idempotency key");
      if (!/^[\w-]{8,100}$/u.test(key))
        throw new Error("Invalid idempotency key");
      return { revision: videoRevision(value.expectedRevision), key };
    });
    if (project.revision !== data.revision)
      throw new ConflictException(
        "The video changed. Review the latest version before exporting.",
      );
    if (
      !project.narrationMediaId ||
      !project.scenes.length ||
      !project.captions.length
    )
      throw new BadRequestException(
        "Add narration, scenes and captions before exporting",
      );
    const narration = await this.media(
      owner,
      projectId,
      project.narrationMediaId,
    );
    if (narration.kind !== "narration")
      throw new BadRequestException("Choose a narration recording");
    parse(() =>
      validateVideoTimeline(
        project.scenes,
        project.captions,
        narration.durationSeconds,
      ),
    );
    // A prepared snapshot must reference bytes which still exist and match their digest.
    await this.download(owner, projectId, narration._id);
    const manifest: VideoExport["manifest"] = {
      project,
      narration,
      width: 720,
      height: 1280,
      fps: 30,
    };
    const manifestHash = hash(JSON.stringify(manifest));
    const now = this.now().toISOString();
    const value = await this.store.insertExport({
      _id: randomUUID(),
      schemaVersion: 1,
      creatorId: owner,
      projectId,
      projectRevision: project.revision,
      idempotencyKey: data.key,
      manifestHash,
      manifest,
      status: "prepared",
      outputMediaId: null,
      createdAt: now,
      updatedAt: now,
    });
    if (value.manifestHash !== manifestHash)
      throw new ConflictException(
        "This export key belongs to a different video revision",
      );
    return publicExport(value);
  }
  async export(owner: string, projectId: string, id: string) {
    await this.project(owner, projectId);
    parse(() => videoId(id));
    const value = await this.store.export(owner, projectId, id);
    if (!value) throw new NotFoundException("Video export not found");
    return publicExport(value);
  }
  async downloadExport(owner: string, projectId: string, id: string) {
    const { media } = await this.exportOutput(owner, projectId, id);
    return this.readMedia(media);
  }
  async exportAccess(owner: string, projectId: string, id: string) {
    return this.accessForMedia(
      (await this.exportOutput(owner, projectId, id)).media,
    );
  }
  async exportOutput(owner: string, projectId: string, id: string) {
    const value = await this.export(owner, projectId, id);
    if (value.status !== "succeeded" || !value.outputMediaId)
      throw new ConflictException("This export is not ready to download");
    const media = await this.media(owner, projectId, value.outputMediaId);
    if (media.kind !== "export")
      throw new ConflictException("Invalid export output");
    return { media, export: value };
  }
  async readExportOutput(owner: string, projectId: string, id: string) {
    const output = await this.exportOutput(owner, projectId, id);
    return { ...output, ...(await this.readMedia(output.media)) };
  }
}
