import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MongoClient } from "mongodb";
import { expect, it } from "vitest";
import { MongoVideoStore } from "../apps/api/src/video/video-store.js";
import { VideoService } from "../apps/api/src/video/video.service.js";
import { LocalMediaStorage } from "../apps/api/src/video/media-storage.js";
import { StoryboardPlanner } from "../apps/api/src/video/storyboard-planner.js";
import { sourceFixture, timeline, wav } from "./fixtures/vid02.js";
import { MongoGenerationStore } from "../apps/api/src/generation/mongo-generation-store.js";

it.skipIf(!process.env.VID02_MONGO_URI)(
  "VID-02 real Mongo persistence, atomic revisions, unique exports and strict validators",
  async () => {
    const client = await MongoClient.connect(process.env.VID02_MONGO_URI!, {
      serverSelectionTimeoutMS: 5000,
    });
    const directory = await mkdtemp(join(tmpdir(), "vid02-mongo-"));
    const source = sourceFixture();
    const db = client.db();
    try {
      await db
        .collection("ai_operations")
        .insertOne([...source.generations.operations.values()][0]! as never);
      const languageId = randomUUID();
      const platformId = randomUUID();
      await db.collection("idea_assets").insertOne({
        ...[...source.generations.assets.values()][0]!,
        languageId,
        platformId,
      } as never);
      await db.collection("content_ideas").insertOne({
        ...source.generations.ideas.get(source.ideaId)!,
        languageId,
        platformId,
        nicheId: randomUUID(),
        creatorId: source.owner,
        origin: "manual_search",
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never);
      const generationStore = new MongoGenerationStore(db);
      const service = new VideoService(
        new MongoVideoStore(db),
        generationStore,
        new LocalMediaStorage(directory),
      );
      const script = await service.approveScript(source.owner, source.approval);
      const project = await service.createProject(source.owner, {
        schemaVersion: 1,
        scriptRevisionId: script._id,
      });
      await expect(service.project(randomUUID(), project._id)).rejects.toThrow(
        "not found",
      );
      await expect(
        service.createProject(source.owner, {
          schemaVersion: 1,
          scriptRevisionId: randomUUID(),
        }),
      ).rejects.toThrow("not found");
      const media = await service.uploadNarration(
        source.owner,
        project._id,
        wav(),
        "audio/wav",
      );
      const changes = {
        schemaVersion: 1,
        expectedRevision: 1,
        ...timeline,
        narrationMediaId: media._id,
      };
      const races = await Promise.allSettled([
        service.updateProject(source.owner, project._id, changes),
        service.updateProject(source.owner, project._id, changes),
      ]);
      expect(races.filter((item) => item.status === "fulfilled")).toHaveLength(
        1,
      );
      const request = {
        schemaVersion: 1,
        expectedRevision: 2,
        idempotencyKey: "mongo-export-1",
      };
      const outputs = await Promise.all(
        Array.from({ length: 5 }, () =>
          service.prepareExport(source.owner, project._id, request),
        ),
      );
      expect(new Set(outputs.map((output) => output._id)).size).toBe(1);
      const reopened = new VideoService(
        new MongoVideoStore(db),
        generationStore,
        new LocalMediaStorage(directory),
      );
      expect((await reopened.project(source.owner, project._id)).revision).toBe(
        2,
      );
      expect(
        (await reopened.download(source.owner, project._id, media._id)).bytes,
      ).toEqual(wav());
      expect(
        (await reopened.export(source.owner, project._id, outputs[0]!._id))
          .manifest.project.script.content,
      ).toBe(script.content);
      await expect(
        new MongoVideoStore(db).media(randomUUID(), project._id, media._id),
      ).resolves.toBeNull();
      await expect(
        new MongoVideoStore(db).export(
          randomUUID(),
          project._id,
          outputs[0]!._id,
        ),
      ).resolves.toBeNull();
      const projects = db.collection("video_projects");
      for (const invalid of [
        { ...project, _id: randomUUID(), revision: 0 },
        { ...project, _id: randomUUID(), schemaVersion: 2 },
        {
          ...project,
          _id: randomUUID(),
          scenes: [{ ...timeline.scenes[0], template: "html" }],
        },
        { ...project, _id: randomUUID(), audioBytes: "forbidden" },
      ]) {
        await expect(
          projects.insertOne(invalid as never),
        ).rejects.toMatchObject({ code: 121 });
      }
      const rawMedia = await db
        .collection("video_media")
        .findOne({ creatorId: source.owner });
      expect(rawMedia).not.toHaveProperty("buffer");
      const index = await db.collection("video_exports").indexes();
      expect(
        index.some(
          (value) => value.name === "video_export_idempotency" && value.unique,
        ),
      ).toBe(true);
      const retryKey = randomUUID();
      const retried = await Promise.all(
        Array.from({ length: 5 }, () =>
          service.createProject(source.owner, {
            schemaVersion: 1,
            scriptRevisionId: script._id,
            idempotencyKey: retryKey,
          }),
        ),
      );
      expect(new Set(retried.map((value) => value._id)).size).toBe(1);
      expect(retried[0]!._id).toBe(retryKey);
      await db.collection("video_projects").insertMany(
        Array.from({ length: 23 }, (_, i) => ({
          ...project,
          _id: randomUUID(),
          createdAt: new Date(Date.UTC(2020, 0, 1, 0, 0, i)).toISOString(),
        })) as never,
      );
      const first = await reopened.list(source.owner);
      expect(first.items).toHaveLength(20);
      expect(first.nextCursor).toBeTruthy();
      const second = await reopened.list(source.owner, first.nextCursor!);
      expect(
        new Set(
          [...first.items, ...second.items].map((item) => item.project._id),
        ).size,
      ).toBe(25);
      expect((await reopened.list(randomUUID())).items).toHaveLength(0);
      expect(
        JSON.stringify(await reopened.workspace(source.owner, project._id)),
      ).not.toContain("storageKey");
      expect(
        (await projects.indexes()).some(
          (value) => value.name === "video_project_library",
        ),
      ).toBe(true);
      const videoStore = new MongoVideoStore(db);
      const updatedService = new VideoService(
        videoStore,
        generationStore,
        new LocalMediaStorage(directory),
        undefined,
        new StoryboardPlanner(videoStore, { AI_PROVIDER: "fake" }),
      );
      const updated = await updatedService.createProject(source.owner, {
        schemaVersion: 1,
        scriptRevisionId: script._id,
      });
      const newerAudio = await updatedService.uploadNarration(
        source.owner,
        updated._id,
        wav(),
        "audio/wav",
      );
      const reviewed = await updatedService.updateProject(
        source.owner,
        updated._id,
        {
          schemaVersion: 1,
          expectedRevision: updated.revision,
          scenes: updated.scenes,
          captions: timeline.captions,
          narrationMediaId: newerAudio._id,
        },
      );
      const snapshot = await updatedService.prepareExport(
        source.owner,
        updated._id,
        {
          schemaVersion: 1,
          expectedRevision: reviewed.revision,
          idempotencyKey: "mongo-new-style",
        },
      );
      expect(
        (await reopened.project(source.owner, updated._id)).templateVersion,
      ).toBe("saffron-v4");
      expect(
        (await reopened.export(source.owner, updated._id, snapshot._id))
          .manifest.project.templateVersion,
      ).toBe("saffron-v4");
      expect(
        (await reopened.export(source.owner, project._id, outputs[0]!._id))
          .manifest.project.templateVersion,
      ).toBe("saffron-v1");
    } finally {
      for (const collection of [
        "video_exports",
        "video_media",
        "video_projects",
        "video_script_revisions",
        "ai_operations",
        "idea_assets",
        "content_ideas",
      ])
        await db.collection(collection).deleteMany({ creatorId: source.owner });
      await client.close();
      await rm(directory, { recursive: true, force: true });
    }
  },
  20000,
);
