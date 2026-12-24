import { InstagramController } from "./instagram/instagram.controller.js";
import { InstagramPublishController } from "./instagram/publish.controller.js";
import { MetaInstagramPublisher } from "./instagram/publish-provider.js";
import { InstagramPublishing } from "./instagram/publish.service.js";
import { InstagramPublishRunner } from "./instagram/publish-runner.js";
import { InstagramPublishRuntime } from "./instagram/publish-runtime.js";
import {
  InstagramPublishStore,
  type InstagramPublishJob,
} from "./instagram/publish-store.js";
import { InstagramMediaController } from "./instagram/media-handoff.controller.js";
import {
  InstagramMediaHandoff,
  instagramMediaOrigin,
  type InstagramMediaGrant,
} from "./instagram/media-handoff.js";
import {
  InstagramService,
  instagramConfig,
} from "./instagram/instagram.service.js";
import {
  MongoInstagramStore,
  MemoryInstagramStore,
} from "./instagram/instagram-store.js";
import { MetaInstagramProvider } from "./instagram/instagram-provider.js";
import { SynthesisController } from "./video/synthesis.controller.js";
import {
  SynthesisService,
  localSynthesisProcessor,
} from "./video/synthesis.service.js";
import {
  MongoSynthesisLedger,
  MemorySynthesisLedger,
} from "./video/synthesis-store.js";
import { ElevenLabsSynthesizer, synthesisConfig } from "./video/elevenlabs.js";
import { Controller, Get, Module } from "@nestjs/common";
import type {
  IdeaRankingProvider,
  IdeaGenerationProvider,
  HealthResponse,
  TextGenerationProvider,
} from "@creator-pulse/contracts";
import { MongoClient } from "mongodb";
import { createMongoRepositories } from "./infrastructure/persistence/mongo-repositories.js";
import { IdentityController } from "./identity/identity.controller.js";
import { InMemoryIdentityRepositories } from "./identity/in-memory-identity-repositories.js";
import { CreatorProfileController } from "./creator/creator-profile.controller.js";
import {
  CreatorProfileService,
  type CreatorProfileDependencies,
} from "./creator/creator-profile.service.js";
import { InMemoryCreatorProfileDependencies } from "./creator/in-memory-creator-repositories.js";
import { DiscoveryController } from "./discovery/discovery.controller.js";
import {
  MongoPilotEvidenceStore,
  PilotEvidenceService,
} from "./research/pilot-evidence.service.js";
import {
  DiscoveryService,
  InMemoryDiscoveryStore,
  MongoDiscoveryStore,
  type DiscoveryStore,
} from "./discovery/discovery.service.js";
import {
  IdentityService,
  type IdentityRepositories,
} from "./identity/identity.service.js";
import {
  DevelopmentMailSink,
  ResendPasswordResetMailer,
  WebhookPasswordResetMailer,
  type PasswordResetMailer,
} from "./identity/password-reset-mailer.js";
import { LanguageController } from "./language/language.controller.js";
import { SafetyController } from "./safety/safety.controller.js";
import {
  createMongoSafetyReportStore,
  InMemorySafetyReportStore,
  SafetyService,
  type SafetyReportStore,
} from "./safety/safety.service.js";
import { GenerationController } from "./generation/generation.controller.js";
import {
  GenerationService,
  InMemoryGenerationQueue,
  InMemoryGenerationStore,
  type GenerationQueue,
  type GenerationStore,
} from "./generation/generation.service.js";
import { InMemoryGenerationProvider } from "./generation/in-memory-generation-provider.js";
import { MongoGenerationStore } from "./generation/mongo-generation-store.js";
import { BullMqGenerationQueue } from "./generation/bullmq-generation-queue.js";
import { createApiAiProvider } from "./generation/gemini-generation-provider.js";
import { aiMode } from "@creator-pulse/ai";
import { InMemoryIdeaRankingProvider } from "./discovery/in-memory-idea-ranking-provider.js";
import { FeedbackController } from "./feedback/feedback.controller.js";
import {
  FeedbackService,
  InMemoryFeedbackStore,
  MongoFeedbackStore,
  type FeedbackStore,
} from "./feedback/feedback.service.js";
import {
  CommercialController,
  PAYMENT_ADAPTER,
} from "./commercial/commercial.controller.js";
import {
  CommercialService,
  InMemoryCommercialStore,
  MongoCommercialStore,
  MockManualPaymentAdapter,
  type CommercialStore,
} from "./commercial/commercial.service.js";
import { ObservabilityController } from "./observability/observability.controller.js";
import { apiLogger } from "./observability/observability.js";
import { LocalPulseController } from "./research/local-pulse.controller.js";
import {
  InMemoryLocalPulseStore,
  LocalPulseService,
  MongoLocalPulseStore,
  type LocalPulseStore,
} from "./research/local-pulse.service.js";

import { VideoController } from "./video/video.controller.js";
import { VideoAccessGuard } from "./video/video-access.guard.js";
import { VideoJobsEnabledGuard } from "./video/video-jobs-enabled.guard.js";
import { VideoService } from "./video/video.service.js";
import { StoryboardPlanner } from "./video/storyboard-planner.js";
import {
  InMemoryVideoStore,
  MongoVideoStore,
  type VideoStore,
} from "./video/video-store.js";
import { LocalMediaStorage, type MediaStorage } from "./video/media-storage.js";
import { resolve } from "node:path";
import { isAbsolute } from "node:path";
import {
  BullVideoQueue,
  inspectInstagramExport,
  LocalVideoStorage,
  MongoVideoJobData,
  MongoVideoLedger,
  VideoJobs,
  videoPolicyFromEnv,
  videoStorageConfig,
  createVideoStorage,
  verifyVideoStorageSchema,
} from "@creator-pulse/video";
import {
  VideoJobsController,
  VIDEO_JOBS,
} from "./video/video-jobs.controller.js";

export const VIDEO_STORE = "VIDEO_STORE";
export const VIDEO_MEDIA_STORAGE = "VIDEO_MEDIA_STORAGE";
export const MONGO_CONNECTION = "MONGO_CONNECTION";

export const IDENTITY_REPOSITORIES = "IDENTITY_REPOSITORIES";
export const PASSWORD_RESET_MAILER = "PASSWORD_RESET_MAILER";
export const CREATOR_PROFILE_DEPENDENCIES = "CREATOR_PROFILE_DEPENDENCIES";
export const DISCOVERY_STORE = "DISCOVERY_STORE";
export const SAFETY_REPORT_STORE = "SAFETY_REPORT_STORE";
export const GENERATION_STORE = "GENERATION_STORE";
export const GENERATION_QUEUE = "GENERATION_QUEUE";
export const GENERATION_PROVIDER = "GENERATION_PROVIDER";
export const COMMERCIAL_STORE = "COMMERCIAL_STORE";
export const LOCAL_PULSE_STORE = "LOCAL_PULSE_STORE";
export const IDEA_RANKING_PROVIDER = "IDEA_RANKING_PROVIDER";
export const IDEA_GENERATION_PROVIDER = "IDEA_GENERATION_PROVIDER";

@Controller("health")
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return {
      status: "ok",
      service: "api",
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  controllers: [
    InstagramController,
    InstagramPublishController,
    InstagramMediaController,
    VideoJobsController,
    VideoController,
    SynthesisController,
    HealthController,
    IdentityController,
    CreatorProfileController,
    DiscoveryController,
    LanguageController,
    SafetyController,
    GenerationController,
    FeedbackController,
    CommercialController,
    ObservabilityController,
    LocalPulseController,
  ],
  providers: [
    {
      provide: InstagramPublishStore,
      useFactory: (client: MongoClient | null) =>
        client
          ? new InstagramPublishStore(
              client
                .db(process.env.MONGODB_DB ?? "creatorpulse")
                .collection<InstagramPublishJob>("instagram_publish_jobs"),
            )
          : null,
      inject: [MONGO_CONNECTION],
    },
    {
      provide: InstagramPublishing,
      useFactory: (
        store: InstagramPublishStore | null,
        videos: VideoService,
        instagram: InstagramService,
        handoff: InstagramMediaHandoff | null,
      ) =>
        store
          ? new InstagramPublishing(
              store,
              videos,
              (owner) => instagram.publishAccess(owner),
              () =>
                process.env.INSTAGRAM_PUBLISH_ENABLED === "true" &&
                (!!handoff ||
                  process.env.INSTAGRAM_UPLOAD_MODE === "resumable") &&
                !!process.env.REDIS_URL,
            )
          : null,
      inject: [
        InstagramPublishStore,
        VideoService,
        InstagramService,
        InstagramMediaHandoff,
      ],
    },
    {
      provide: InstagramPublishRuntime,
      useFactory: (
        client: MongoClient | null,
        store: InstagramPublishStore | null,
        videos: VideoService,
        instagram: InstagramService,
        handoff: InstagramMediaHandoff | null,
      ) => {
        const redis = process.env.REDIS_URL;
        if (
          !client ||
          !store ||
          !redis ||
          process.env.INSTAGRAM_ENABLED !== "true" ||
          (!handoff &&
            process.env.INSTAGRAM_UPLOAD_MODE !== "resumable" &&
            process.env.INSTAGRAM_PUBLISH_ENABLED !== "true")
        )
          return null;
        const owners = new MongoVideoJobData(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
        const runner = new InstagramPublishRunner(
          store,
          videos,
          handoff,
          async (owner) =>
            (await owners.ownerActive(owner))
              ? instagram.publishAccess(owner)
              : null,
          new MetaInstagramPublisher(),
          () =>
            process.env.INSTAGRAM_PUBLISH_ENABLED === "true" &&
            (!!handoff || process.env.INSTAGRAM_UPLOAD_MODE === "resumable"),
          Date.now,
          undefined,
          process.env.INSTAGRAM_UPLOAD_MODE === "resumable",
        );
        return new InstagramPublishRuntime(redis, store, runner);
      },
      inject: [
        MONGO_CONNECTION,
        InstagramPublishStore,
        VideoService,
        InstagramService,
        InstagramMediaHandoff,
      ],
    },
    {
      provide: InstagramMediaHandoff,
      useFactory: (
        client: MongoClient | null,
        videos: VideoService,
        instagram: InstagramService,
        publishing: InstagramPublishStore | null,
      ) => {
        if (!client || process.env.INSTAGRAM_ENABLED !== "true") return null;
        const origin = instagramMediaOrigin(process.env.INSTAGRAM_MEDIA_ORIGIN);
        if (!origin) return null;
        const db = client.db(process.env.MONGODB_DB ?? "creatorpulse");
        const jobs = new MongoVideoJobData(db);
        return new InstagramMediaHandoff(
          db.collection<InstagramMediaGrant>("instagram_media_grants"),
          videos,
          (owner) => jobs.ownerActive(owner),
          (owner) => instagram.handoffDestination(owner),
          origin,
          (bytes) =>
            inspectInstagramExport(
              bytes,
              process.env.VIDEO_FFPROBE_PATH ?? "ffprobe",
            ),
          Date.now,
          (binding) =>
            publishing?.permitsMedia(binding) ?? Promise.resolve(false),
        );
      },
      inject: [
        MONGO_CONNECTION,
        VideoService,
        InstagramService,
        InstagramPublishStore,
      ],
    },
    {
      provide: InstagramService,
      useFactory: (client: MongoClient | null) => {
        const config = instagramConfig(process.env);
        if (config && !client)
          throw new Error("Instagram connection requires durable MongoDB.");
        return new InstagramService(
          client
            ? new MongoInstagramStore(
                client.db(process.env.MONGODB_DB ?? "creatorpulse"),
              )
            : new MemoryInstagramStore(),
          config ? new MetaInstagramProvider(config) : null,
          config,
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: VIDEO_JOBS,
      useFactory: (client: MongoClient | null) => {
        const storageConfig = videoStorageConfig();
        const root = process.env.VIDEO_MEDIA_ROOT;
        if (
          process.env.VIDEO_JOBS_ENABLED !== "true" ||
          !client ||
          !process.env.REDIS_URL ||
          !root ||
          !isAbsolute(root)
        )
          return null;
        return new VideoJobs(
          new MongoVideoLedger(
            client.db(process.env.MONGODB_DB ?? "creatorpulse"),
          ),
          new MongoVideoJobData(
            client.db(process.env.MONGODB_DB ?? "creatorpulse"),
          ),
          storageConfig.provider === "r2"
            ? createVideoStorage(
                client.db(process.env.MONGODB_DB ?? "creatorpulse"),
              )
            : new LocalVideoStorage(root),
          new BullVideoQueue(process.env.REDIS_URL),
          videoPolicyFromEnv(),
        );
      },
      inject: [MONGO_CONNECTION],
    },
    VideoAccessGuard,
    VideoJobsEnabledGuard,
    {
      provide: VIDEO_STORE,
      useFactory: (client: MongoClient | null): VideoStore =>
        client
          ? new MongoVideoStore(
              client.db(process.env.MONGODB_DB ?? "creatorpulse"),
            )
          : new InMemoryVideoStore(),
      inject: [MONGO_CONNECTION],
    },
    {
      provide: VIDEO_MEDIA_STORAGE,
      useFactory: async (client: MongoClient | null): Promise<MediaStorage> => {
        const config = videoStorageConfig();
        if (config.provider === "r2") {
          if (!client) throw new Error("R2 video storage requires MongoDB");
          const db = client.db(process.env.MONGODB_DB ?? "creatorpulse");
          await verifyVideoStorageSchema(db);
          return createVideoStorage(db);
        }
        return new LocalMediaStorage(
          resolve(process.env.VIDEO_MEDIA_ROOT ?? ".video-media"),
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: VideoService,
      useFactory: (
        store: VideoStore,
        generations: GenerationStore,
        storage: MediaStorage,
      ) =>
        new VideoService(
          store,
          generations,
          storage,
          undefined,
          new StoryboardPlanner(store),
        ),
      inject: [VIDEO_STORE, GENERATION_STORE, VIDEO_MEDIA_STORAGE],
    },
    {
      provide: SynthesisService,
      useFactory: (
        client: MongoClient | null,
        videos: VideoService,
        store: VideoStore,
        storage: MediaStorage,
      ) => {
        const config = synthesisConfig();
        if (!client) config.enabled = false;
        return new SynthesisService(
          videos,
          store,
          storage,
          client
            ? new MongoSynthesisLedger(
                client.db(process.env.MONGODB_DB ?? "creatorpulse"),
              )
            : new MemorySynthesisLedger(),
          new ElevenLabsSynthesizer(config),
          config,
          localSynthesisProcessor(),
        );
      },
      inject: [
        MONGO_CONNECTION,
        VideoService,
        VIDEO_STORE,
        VIDEO_MEDIA_STORAGE,
      ],
    },
    { provide: MONGO_CONNECTION, useFactory: connectMongo },
    {
      provide: COMMERCIAL_STORE,
      useFactory: async (
        client: MongoClient | null,
      ): Promise<CommercialStore> => {
        if (!client) return new InMemoryCommercialStore();
        return new MongoCommercialStore(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: CommercialService,
      useFactory: (store: CommercialStore) => new CommercialService(store),
      inject: [COMMERCIAL_STORE],
    },
    {
      provide: PAYMENT_ADAPTER,
      useFactory: () => new MockManualPaymentAdapter(),
    },
    {
      provide: SAFETY_REPORT_STORE,
      useFactory: async (
        client: MongoClient | null,
      ): Promise<SafetyReportStore> => {
        if (!client) return new InMemorySafetyReportStore();
        return createMongoSafetyReportStore(
          client,
          process.env.MONGODB_DB ?? "creatorpulse",
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: SafetyService,
      useFactory: (reports: SafetyReportStore) => new SafetyService(reports),
      inject: [SAFETY_REPORT_STORE],
    },
    {
      provide: GENERATION_STORE,
      useFactory: async (
        client: MongoClient | null,
        discovery: DiscoveryStore,
      ): Promise<GenerationStore> => {
        if (!client) return new InMemoryGenerationStore(undefined, discovery);
        return new MongoGenerationStore(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
      },
      inject: [MONGO_CONNECTION, DISCOVERY_STORE],
    },
    {
      provide: GENERATION_QUEUE,
      useFactory: (): GenerationQueue =>
        process.env.REDIS_URL
          ? new BullMqGenerationQueue(process.env.REDIS_URL)
          : new InMemoryGenerationQueue(),
    },
    {
      provide: GENERATION_PROVIDER,
      useFactory: () =>
        aiMode(process.env) === "fake"
          ? new InMemoryGenerationProvider()
          : createApiAiProvider(),
    },
    {
      provide: GenerationService,
      useFactory: (
        store: GenerationStore,
        queue: GenerationQueue,
        provider: TextGenerationProvider,
        commercial: CommercialService,
        pilotEvidence: PilotEvidenceService | null,
      ) => {
        const service = new GenerationService(
          store,
          queue,
          provider,
          undefined,
          commercial,
          undefined,
          pilotEvidence,
        );
        if (queue instanceof InMemoryGenerationQueue)
          queue.register((job) => service.process(job));
        return service;
      },
      inject: [
        GENERATION_STORE,
        GENERATION_QUEUE,
        GENERATION_PROVIDER,
        CommercialService,
        PilotEvidenceService,
      ],
    },
    {
      provide: IDENTITY_REPOSITORIES,
      useFactory: async (
        client: MongoClient | null,
      ): Promise<IdentityRepositories> => {
        if (!client) {
          const memory = new InMemoryIdentityRepositories();
          return {
            users: memory.users,
            sessions: memory.sessions,
            passwordResets: memory.passwordResets,
            auditLogs: memory.auditLogs,
          };
        }
        const repositories = createMongoRepositories(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
        return {
          users: repositories.users,
          sessions: repositories.sessions,
          passwordResets: repositories.passwordResets,
          auditLogs: repositories.auditLogs,
        };
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: CREATOR_PROFILE_DEPENDENCIES,
      useFactory: async (
        client: MongoClient | null,
      ): Promise<CreatorProfileDependencies> => {
        if (!client) return new InMemoryCreatorProfileDependencies();
        const repositories = createMongoRepositories(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
        return {
          profiles: repositories.creatorProfiles,
          niches: repositories.niches,
          languages: repositories.languages,
          platforms: repositories.platforms,
        };
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: CreatorProfileService,
      useFactory: (dependencies: CreatorProfileDependencies) =>
        new CreatorProfileService(dependencies),
      inject: [CREATOR_PROFILE_DEPENDENCIES],
    },
    {
      provide: LOCAL_PULSE_STORE,
      useFactory: async (
        client: MongoClient | null,
      ): Promise<LocalPulseStore> => {
        if (!client) return new InMemoryLocalPulseStore();
        return new MongoLocalPulseStore(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: LocalPulseService,
      useFactory: (profiles: CreatorProfileService, store: LocalPulseStore) =>
        new LocalPulseService(profiles, store),
      inject: [CreatorProfileService, LOCAL_PULSE_STORE],
    },
    {
      provide: DISCOVERY_STORE,
      useFactory: async (
        client: MongoClient | null,
        videos: VideoStore,
      ): Promise<DiscoveryStore> => {
        if (!client) {
          const store = new InMemoryDiscoveryStore();
          store.videoStore = videos;
          return store;
        }
        return new MongoDiscoveryStore(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
      },
      inject: [MONGO_CONNECTION, VIDEO_STORE],
    },
    {
      provide: "FEEDBACK_STORE",
      useFactory: async (
        client: MongoClient | null,
      ): Promise<FeedbackStore> => {
        if (!client) return new InMemoryFeedbackStore();
        return new MongoFeedbackStore(
          client.db(process.env.MONGODB_DB ?? "creatorpulse"),
        );
      },
      inject: [MONGO_CONNECTION],
    },
    {
      provide: FeedbackService,
      useFactory: (store: FeedbackStore) => new FeedbackService(store),
      inject: ["FEEDBACK_STORE"],
    },
    {
      provide: PilotEvidenceService,
      useFactory: (
        client: MongoClient | null,
        profiles: CreatorProfileService,
      ) => {
        const creatorIds = new Set(
          (process.env.RAG_PILOT_CREATOR_IDS ?? "")
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean),
        );
        if (!creatorIds.size) return null;
        return new PilotEvidenceService(
          creatorIds,
          profiles,
          client
            ? new MongoPilotEvidenceStore(
                client.db(process.env.MONGODB_DB ?? "creatorpulse"),
              )
            : null,
        );
      },
      inject: [MONGO_CONNECTION, CreatorProfileService],
    },
    {
      provide: DiscoveryService,
      useFactory: (
        store: DiscoveryStore,
        profiles: CreatorProfileService,
        ideaRanking: IdeaRankingProvider,
        ideaGeneration: IdeaGenerationProvider,
        pilotEvidence: PilotEvidenceService | null,
      ) =>
        new DiscoveryService(
          store,
          profiles,
          ideaRanking,
          ideaGeneration,
          pilotEvidence,
        ),
      inject: [
        DISCOVERY_STORE,
        CreatorProfileService,
        IDEA_RANKING_PROVIDER,
        IDEA_GENERATION_PROVIDER,
        PilotEvidenceService,
      ],
    },
    {
      provide: IDEA_RANKING_PROVIDER,
      useFactory: () =>
        aiMode(process.env) === "fake"
          ? new InMemoryIdeaRankingProvider()
          : createApiAiProvider(),
    },
    {
      provide: IDEA_GENERATION_PROVIDER,
      useFactory: () =>
        aiMode(process.env) === "fake"
          ? new InMemoryIdeaRankingProvider()
          : createApiAiProvider(),
    },
    {
      provide: PASSWORD_RESET_MAILER,
      useFactory: () => {
        if (process.env.NODE_ENV === "production") {
          const provider = process.env.PASSWORD_RESET_MAIL_PROVIDER;
          if (provider === "resend") {
            return new ResendPasswordResetMailer(
              process.env.RESEND_API_KEY ?? "",
              process.env.PASSWORD_RESET_FROM ?? "",
              process.env.PUBLIC_WEB_HOST ?? "",
            );
          }
          if (provider && provider !== "webhook") {
            throw new Error("Invalid password reset mail provider");
          }
          const webhookUrl = process.env.PASSWORD_RESET_MAIL_WEBHOOK_URL;
          if (!webhookUrl) {
            if (!provider && process.env.BETA_INVITES_ENABLED === "true")
              return null;
            throw new Error(
              "PASSWORD_RESET_MAIL_WEBHOOK_URL must be configured in production",
            );
          }
          return new WebhookPasswordResetMailer(webhookUrl);
        }
        return new DevelopmentMailSink();
      },
    },
    {
      provide: IdentityService,
      useFactory: (
        repositories: IdentityRepositories,
        mailer: PasswordResetMailer | null,
      ) => new IdentityService(repositories, mailer),
      inject: [IDENTITY_REPOSITORIES, PASSWORD_RESET_MAILER],
    },
  ],
})
export class AppModule {}

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) return null;
  try {
    return await MongoClient.connect(uri, {
      serverSelectionTimeoutMS: Number(
        process.env.MONGODB_CONNECT_TIMEOUT_MS ?? 2500,
      ),
    });
  } catch (error) {
    if (process.env.NODE_ENV === "production") throw error;
    apiLogger.warn("database.mongo.unavailable", {
      fallback: "in-memory",
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return null;
  }
}
