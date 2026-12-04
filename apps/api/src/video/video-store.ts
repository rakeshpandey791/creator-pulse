import type { Db } from "mongodb";
import type { SynthesisControl } from "./synthesis-store.js";
import type { VideoControl } from "@creator-pulse/video";
import type {
  VideoProject,
  Storyboard,
  VideoCaption,
  VideoScriptRevision,
  VideoMedia,
  VideoExport,
} from "@creator-pulse/contracts";

export type VideoProjectCursor = { createdAt: string; id: string };
export interface VideoStore {
  narrationCaptions(
    owner: string,
    projectId: string,
    mediaId: string,
  ): Promise<VideoCaption[]>;
  storyboard(owner: string, cacheKey: string): Promise<Storyboard | null>;
  projectsPage(
    owner: string,
    after?: VideoProjectCursor,
  ): Promise<VideoProject[]>;
  projectExports(owner: string, projectId: string): Promise<VideoExport[]>;
  insertScript(value: VideoScriptRevision): Promise<void>;
  script(owner: string, id: string): Promise<VideoScriptRevision | null>;
  insertProject(value: VideoProject): Promise<void>;
  project(owner: string, id: string): Promise<VideoProject | null>;
  replaceProject(
    value: VideoProject,
    expectedRevision: number,
  ): Promise<boolean>;
  insertMedia(value: VideoMedia): Promise<void>;
  media(
    owner: string,
    projectId: string,
    id: string,
  ): Promise<VideoMedia | null>;
  insertExport(value: VideoExport): Promise<VideoExport>;
  export(
    owner: string,
    projectId: string,
    id: string,
  ): Promise<VideoExport | null>;
}

export class InMemoryVideoStore implements VideoStore {
  readonly verifiedNarration = new Map<
    string,
    { owner: string; projectId: string; captions: VideoCaption[] }
  >();
  async narrationCaptions(owner: string, projectId: string, mediaId: string) {
    const found = this.verifiedNarration.get(mediaId);
    return found?.owner === owner && found.projectId === projectId
      ? structuredClone(found.captions)
      : [];
  }
  async storyboard(owner: string, cacheKey: string) {
    const found = [...this.projects.values()].find(
      (p) =>
        p.creatorId === owner &&
        p.storyboard?.cacheKey === cacheKey &&
        p.storyboard.mode === "ai",
    );
    return found?.storyboard ? structuredClone(found.storyboard) : null;
  }
  readonly scripts = new Map<string, VideoScriptRevision>();
  readonly projects = new Map<string, VideoProject>();
  readonly mediaItems = new Map<string, VideoMedia>();
  readonly exports = new Map<string, VideoExport>();
  async projectsPage(owner: string, after?: VideoProjectCursor) {
    return structuredClone(
      [...this.projects.values()]
        .filter(
          (item) =>
            item.creatorId === owner &&
            (!after ||
              item.createdAt < after.createdAt ||
              (item.createdAt === after.createdAt && item._id < after.id)),
        )
        .sort(
          (a, b) =>
            b.createdAt.localeCompare(a.createdAt) ||
            b._id.localeCompare(a._id),
        )
        .slice(0, 21),
    );
  }
  async projectExports(owner: string, projectId: string) {
    return structuredClone(
      [...this.exports.values()]
        .filter(
          (item) => item.creatorId === owner && item.projectId === projectId,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20),
    );
  }
  async insertScript(value: VideoScriptRevision) {
    this.scripts.set(value._id, structuredClone(value));
  }
  async script(owner: string, id: string) {
    const value = this.scripts.get(id);
    return value?.creatorId === owner ? structuredClone(value) : null;
  }
  async insertProject(value: VideoProject) {
    if (!this.projects.has(value._id))
      this.projects.set(value._id, structuredClone(value));
  }
  async project(owner: string, id: string) {
    const value = this.projects.get(id);
    return value?.creatorId === owner ? structuredClone(value) : null;
  }
  async replaceProject(value: VideoProject, expectedRevision: number) {
    const current = this.projects.get(value._id);
    if (
      !current ||
      current.creatorId !== value.creatorId ||
      current.revision !== expectedRevision
    )
      return false;
    this.projects.set(value._id, structuredClone(value));
    return true;
  }
  async insertMedia(value: VideoMedia) {
    this.mediaItems.set(value._id, structuredClone(value));
  }
  async media(owner: string, projectId: string, id: string) {
    const value = this.mediaItems.get(id);
    return value?.creatorId === owner && value.projectId === projectId
      ? structuredClone(value)
      : null;
  }
  async insertExport(value: VideoExport) {
    const existing = [...this.exports.values()].find(
      (item) =>
        item.creatorId === value.creatorId &&
        item.projectId === value.projectId &&
        item.idempotencyKey === value.idempotencyKey,
    );
    if (existing) return structuredClone(existing);
    this.exports.set(value._id, structuredClone(value));
    return structuredClone(value);
  }
  async export(owner: string, projectId: string, id: string) {
    const value = this.exports.get(id);
    return value?.creatorId === owner && value.projectId === projectId
      ? structuredClone(value)
      : null;
  }
}

export class MongoVideoStore implements VideoStore {
  constructor(private readonly db: Db) {}
  async narrationCaptions(
    creatorId: string,
    projectId: string,
    mediaId: string,
  ) {
    const control = await this.db
      .collection<VideoControl>("video_job_control")
      .findOne({ _id: "pilot" });
    const job = control?.jobs.find(
      (j) =>
        j.creatorId === creatorId &&
        j.projectId === projectId &&
        j.kind === "narration" &&
        j.status === "review_required" &&
        j.output?._id === mediaId &&
        j.draft?.mode === "automatic",
    );
    if (job?.draft?.captions) return job.draft.captions;
    const synthesis = await this.db
      .collection<SynthesisControl>("video_synthesis")
      .findOne({ _id: "elevenlabs" });
    const take = synthesis?.records.find(
      (r) =>
        r.owner === creatorId &&
        r.projectId === projectId &&
        r.media?._id === mediaId &&
        r.status === "ready" &&
        r.draft?.mode === "automatic" &&
        r.provenance.timing === "provider_characters",
    );
    return take?.draft?.captions ?? [];
  }
  async storyboard(creatorId: string, cacheKey: string) {
    const project = await this.db
      .collection<VideoProject>("video_projects")
      .findOne({ creatorId, "storyboard.cacheKey": cacheKey });
    return project?.storyboard ?? null;
  }
  projectsPage(creatorId: string, after?: VideoProjectCursor) {
    return this.db
      .collection<VideoProject>("video_projects")
      .find({
        creatorId,
        ...(after
          ? {
              $or: [
                { createdAt: { $lt: after.createdAt } },
                { createdAt: after.createdAt, _id: { $lt: after.id } },
              ],
            }
          : {}),
      })
      .sort({ createdAt: -1, _id: -1 })
      .limit(21)
      .toArray();
  }
  projectExports(creatorId: string, projectId: string) {
    return this.db
      .collection<VideoExport>("video_exports")
      .find({ creatorId, projectId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(20)
      .toArray();
  }
  async insertScript(value: VideoScriptRevision) {
    await this.db
      .collection<VideoScriptRevision>("video_script_revisions")
      .insertOne(value);
  }
  script(creatorId: string, _id: string) {
    return this.db
      .collection<VideoScriptRevision>("video_script_revisions")
      .findOne({ creatorId, _id });
  }
  async insertProject(value: VideoProject) {
    await this.db
      .collection<VideoProject>("video_projects")
      .updateOne(
        { _id: value._id, creatorId: value.creatorId },
        { $setOnInsert: value },
        { upsert: true },
      );
  }
  project(creatorId: string, _id: string) {
    return this.db
      .collection<VideoProject>("video_projects")
      .findOne({ creatorId, _id });
  }
  async replaceProject(value: VideoProject, expectedRevision: number) {
    const result = await this.db
      .collection<VideoProject>("video_projects")
      .replaceOne(
        {
          _id: value._id,
          creatorId: value.creatorId,
          revision: expectedRevision,
        },
        value,
      );
    return result.modifiedCount === 1;
  }
  async insertMedia(value: VideoMedia) {
    await this.db.collection<VideoMedia>("video_media").insertOne(value);
  }
  media(creatorId: string, projectId: string, _id: string) {
    return this.db
      .collection<VideoMedia>("video_media")
      .findOne({ creatorId, projectId, _id });
  }
  async insertExport(value: VideoExport) {
    const collection = this.db.collection<VideoExport>("video_exports");
    const filter = {
      creatorId: value.creatorId,
      projectId: value.projectId,
      idempotencyKey: value.idempotencyKey,
    };
    try {
      await collection.updateOne(
        filter,
        { $setOnInsert: value },
        { upsert: true },
      );
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === 11000))
        throw error;
    }
    const result = await collection.findOne(filter);
    if (!result) throw new Error("Export persistence failed");
    return result;
  }
  export(creatorId: string, projectId: string, _id: string) {
    return this.db
      .collection<VideoExport>("video_exports")
      .findOne({ creatorId, projectId, _id });
  }
}
