import type { Db } from "mongodb";
import type {
  VideoExport,
  VideoJob,
  VideoMedia,
  VideoProject,
  VideoScriptRevision,
} from "@creator-pulse/contracts";
export interface VideoJobData {
  project(owner: string, id: string): Promise<VideoProject | null>;
  export(
    owner: string,
    project: string,
    id: string,
  ): Promise<VideoExport | null>;
  media(owner: string, project: string, id: string): Promise<VideoMedia | null>;
  publish(job: VideoJob): Promise<void>;
  allMedia(): Promise<VideoMedia[]>;
  deleteMedia(media: VideoMedia): Promise<void>;
  owners(): Promise<string[]>;
  ownerActive(owner: string): Promise<boolean>;
  purgeOwner(owner: string): Promise<void>;
}
export class MemoryVideoJobData implements VideoJobData {
  readonly inactive = new Set<string>();
  constructor(
    readonly projects = new Map<string, VideoProject>(),
    readonly exports = new Map<string, VideoExport>(),
    readonly mediaItems = new Map<string, VideoMedia>(),
    readonly scripts = new Map<string, VideoScriptRevision>(),
  ) {}
  async project(owner: string, id: string) {
    const value = this.projects.get(id);
    return value?.creatorId === owner ? structuredClone(value) : null;
  }
  async export(owner: string, project: string, id: string) {
    const value = this.exports.get(id);
    return value?.creatorId === owner && value.projectId === project
      ? structuredClone(value)
      : null;
  }
  async media(owner: string, project: string, id: string) {
    const value = this.mediaItems.get(id);
    return value?.creatorId === owner && value.projectId === project
      ? structuredClone(value)
      : null;
  }
  async publish(job: VideoJob) {
    if (!(await this.ownerActive(job.creatorId))) return;
    if (job.output && ["succeeded", "review_required"].includes(job.status))
      this.mediaItems.set(job.output._id, structuredClone(job.output));
    for (const id of job.exportIds) {
      const value = this.exports.get(id);
      if (!value || value.creatorId !== job.creatorId) continue;
      if (
        value.updatedAt > job.updatedAt ||
        (value.status === "succeeded" && job.status !== "succeeded") ||
        (["failed", "cancelled"].includes(value.status) &&
          !["succeeded", "failed", "cancelled"].includes(job.status))
      )
        continue;
      value.status =
        job.status === "succeeded"
          ? "succeeded"
          : job.status === "failed"
            ? "failed"
            : job.status === "cancelled"
              ? "cancelled"
              : job.status === "rendering"
                ? "rendering"
                : "queued";
      value.outputMediaId =
        job.status === "succeeded" ? (job.output?._id ?? null) : null;
      value.updatedAt = job.updatedAt;
    }
  }
  async allMedia() {
    return structuredClone([...this.mediaItems.values()]);
  }
  async deleteMedia(media: VideoMedia) {
    this.mediaItems.delete(media._id);
    for (const project of this.projects.values())
      if (
        project.creatorId === media.creatorId &&
        project.narrationMediaId === media._id
      ) {
        project.narrationMediaId = null;
        project.revision++;
      }
    for (const [id, output] of this.exports)
      if (
        output.creatorId === media.creatorId &&
        !output.outputMediaId &&
        output.manifest.narration._id === media._id
      )
        this.exports.delete(id);
  }
  async owners() {
    return [
      ...new Set(
        [
          ...this.projects.values(),
          ...this.mediaItems.values(),
          ...this.exports.values(),
          ...this.scripts.values(),
        ].map((value) => value.creatorId),
      ),
    ];
  }
  async ownerActive(owner: string) {
    return !this.inactive.has(owner);
  }
  async purgeOwner(owner: string) {
    for (const map of [
      this.projects,
      this.mediaItems,
      this.exports,
      this.scripts,
    ])
      for (const [id, value] of map)
        if (value.creatorId === owner) map.delete(id);
  }
}
export class MongoVideoJobData implements VideoJobData {
  constructor(private readonly db: Db) {}
  project(creatorId: string, _id: string) {
    return this.db
      .collection<VideoProject>("video_projects")
      .findOne({ creatorId, _id });
  }
  export(creatorId: string, projectId: string, _id: string) {
    return this.db
      .collection<VideoExport>("video_exports")
      .findOne({ creatorId, projectId, _id });
  }
  media(creatorId: string, projectId: string, _id: string) {
    return this.db
      .collection<VideoMedia>("video_media")
      .findOne({ creatorId, projectId, _id });
  }
  async publish(job: VideoJob) {
    if (!(await this.ownerActive(job.creatorId))) return;
    if (job.output && ["succeeded", "review_required"].includes(job.status))
      await this.db
        .collection<VideoMedia>("video_media")
        .updateOne(
          { _id: job.output._id, creatorId: job.creatorId },
          { $setOnInsert: job.output },
          { upsert: true },
        );
    const status =
      job.status === "succeeded"
        ? "succeeded"
        : job.status === "failed"
          ? "failed"
          : job.status === "cancelled"
            ? "cancelled"
            : job.status === "rendering"
              ? "rendering"
              : "queued";
    if (job.exportIds.length)
      await this.db.collection<VideoExport>("video_exports").updateMany(
        {
          _id: { $in: job.exportIds },
          creatorId: job.creatorId,
          projectId: job.projectId,
          updatedAt: { $lte: job.updatedAt },
          ...(job.status === "succeeded"
            ? {}
            : {
                status: {
                  $nin: [
                    "succeeded",
                    ...(["failed", "cancelled"].includes(job.status)
                      ? []
                      : ["failed", "cancelled"]),
                  ] as VideoExport["status"][],
                },
              }),
        },
        {
          $set: {
            status,
            outputMediaId:
              status === "succeeded" ? (job.output?._id ?? null) : null,
            updatedAt: job.updatedAt,
          },
        },
      );
    if (!(await this.ownerActive(job.creatorId)))
      await this.purgeOwner(job.creatorId);
  }
  async allMedia() {
    const media = await this.db
      .collection<VideoMedia>("video_media")
      .find()
      .limit(10001)
      .toArray();
    if (media.length > 10000)
      throw new Error(
        "Media inventory exceeds pilot capacity; cleanup requires an operator",
      );
    return media;
  }
  async deleteMedia(media: VideoMedia) {
    await this.db
      .collection<VideoProject>("video_projects")
      .updateMany(
        { creatorId: media.creatorId, narrationMediaId: media._id },
        { $set: { narrationMediaId: null }, $inc: { revision: 1 } },
      );
    await this.db.collection<VideoExport>("video_exports").deleteMany({
      creatorId: media.creatorId,
      outputMediaId: null,
      "manifest.narration._id": media._id,
    });
    await this.db
      .collection<VideoMedia>("video_media")
      .deleteOne({ _id: media._id, creatorId: media.creatorId });
    await this.db.collection("video_synthesis").updateOne(
      { _id: "elevenlabs" as never },
      {
        $pull: {
          records: { owner: media.creatorId, "media._id": media._id },
        } as never,
        $inc: { version: 1 },
      },
    );
  }
  async owners() {
    const owners = new Set<string>();
    for (const name of [
      "video_projects",
      "video_media",
      "video_exports",
      "video_script_revisions",
    ])
      for (const id of await this.db.collection(name).distinct("creatorId"))
        owners.add(String(id));
    for (const id of await this.db
      .collection("instagram_publish_jobs")
      .distinct("owner"))
      owners.add(String(id));
    return [...owners];
  }
  async ownerActive(owner: string) {
    return !!(await this.db
      .collection("users")
      .findOne({ _id: owner as never, status: "active", deletedAt: null }));
  }
  async purgeOwner(creatorId: string) {
    await this.db.collection("video_synthesis").updateOne(
      { _id: "elevenlabs" as never },
      {
        $pull: { records: { owner: creatorId } } as never,
        $unset: { [`owners.${creatorId}`]: "" },
        $inc: { version: 1 },
      },
    );
    for (const collection of [
      "video_projects",
      "video_exports",
      "video_media",
      "video_script_revisions",
    ])
      await this.db.collection(collection).deleteMany({ creatorId });
    await this.db
      .collection("instagram_media_grants")
      .deleteMany({ owner: creatorId });
    await this.db
      .collection("instagram_publish_jobs")
      .deleteMany({ owner: creatorId });
  }
}
