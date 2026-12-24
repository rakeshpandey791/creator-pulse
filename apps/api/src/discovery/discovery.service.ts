import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { buildLanguagePromptContext } from "@creator-pulse/contracts";
import type {
  IdeaGenerationProvider,
  IdeaRankingProvider,
  IdeaRankingCandidate,
  PilotEvidenceBundle,
} from "@creator-pulse/contracts";
import type { Db, Filter } from "mongodb";
import type {
  ContentIdea,
  ContentTopic,
  IdeaEvidence,
  IdeaSourceDocument,
} from "../research/idea-creation.service.js";
import type { IdeaScoreSnapshot } from "../research/scoring.service.js";
import {
  generateRecommendations,
  RecommendationService,
  type RecommendationRecord,
  type RecommendationStore,
} from "./recommendations.service.js";
import type { CreatorProfile } from "../infrastructure/persistence/repository-ports.js";
import type { CreatorProfileService } from "../creator/creator-profile.service.js";
import type { GenerationAsset } from "../generation/generation.service.js";
import { searchTermPattern, searchTerms } from "./search-terms.js";
import type { PilotEvidenceService } from "../research/pilot-evidence.service.js";
import {
  alreadyCovered,
  buildTodayProgress,
  mongoTodayProgress,
  type TodayProgress,
} from "./today-progress.js";
import type { VideoStore } from "../video/video-store.js";
import { TODAY_STARTER_PREFIX, todayStarter } from "./today-starters.js";

export type DiscoveryPage<T> = {
  items: T[];
  nextCursor: string | null;
};

export type DiscoveryListInput = {
  query?: string;
  languageId?: string;
  platformId?: string;
  nicheId?: string;
  limit: number;
  cursor?: string;
  refresh?: boolean;
  includeCreated?: boolean;
};

type TodayContext = Pick<
  CreatorProfile,
  "nicheIds" | "languageIds" | "platformIds"
>;

export type IdeaStatus =
  "saved" | "planned" | "scripted" | "published" | "dismissed";

export type SavedIdeaRecord = {
  _id: string;
  creatorId: string;
  ideaId: string;
  savedAt: Date;
  bookmarkLabel?: string;
  currentStatus?: IdeaStatus;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type IdeaStatusEventRecord = {
  _id: string;
  creatorId: string;
  ideaId: string;
  status: IdeaStatus;
  occurredAt: Date;
  source: "user" | "system";
  note?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type IdeaAssetRecord = {
  _id: string;
  ideaId: string;
  creatorId: string;
  assetType: "hook" | "script" | "cta";
  languageId?: string;
  platformId?: string;
  content: string;
  generationId?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type DiscoveryStore = RecommendationStore & {
  todayProgress(creatorId: string): Promise<TodayProgress>;
  listIdeas(input: DiscoveryListInput): Promise<DiscoveryPage<ContentIdea>>;
  listTodayIdeas(
    context: TodayContext,
    dismissedIds: string[],
    limit: number,
  ): Promise<ContentIdea[]>;
  saveGeneratedIdea(
    idea: ContentIdea,
    topic?: ContentTopic,
  ): Promise<ContentIdea>;
  findIdeaById(ideaId: string): Promise<ContentIdea | null>;
  findCurrentScore(ideaId: string): Promise<IdeaScoreSnapshot | null>;
  listEvidence(ideaId: string, limit: number): Promise<IdeaEvidence[]>;
  findSourceDocument(
    sourceDocumentId: string,
  ): Promise<IdeaSourceDocument | null>;
  listRecommendations(
    creatorId: string,
    feedDate: Date,
    surface: "daily_feed" | "search",
    limit: number,
    cursor?: string,
    profileVersion?: number,
  ): Promise<DiscoveryPage<RecommendationRecord>>;
  listDismissedIdeaIds(creatorId: string): Promise<string[]>;
  updateRecommendationAction(
    creatorId: string,
    ideaId: string,
    action: "save" | "dismiss",
    feedDate: Date,
  ): Promise<RecommendationRecord | null>;
  saveIdea(
    creatorId: string,
    ideaId: string,
    bookmarkLabel?: string,
  ): Promise<SavedIdeaRecord>;
  removeSavedIdea(
    creatorId: string,
    ideaId: string,
  ): Promise<SavedIdeaRecord | null>;
  listSavedIdeas(
    creatorId: string,
    limit: number,
    cursor?: string,
    status?: IdeaStatus,
  ): Promise<DiscoveryPage<SavedIdeaRecord>>;
  getCurrentIdeaStatus(
    creatorId: string,
    ideaId: string,
  ): Promise<IdeaStatusEventRecord | null>;
  listIdeaStatusEvents(
    creatorId: string,
    ideaId: string,
  ): Promise<IdeaStatusEventRecord[]>;
  appendIdeaStatus(
    event: IdeaStatusEventRecord,
  ): Promise<IdeaStatusEventRecord>;
  listIdeaAssets(creatorId: string, ideaId: string): Promise<IdeaAssetRecord[]>;
  setSavedIdeaStatus(
    creatorId: string,
    ideaId: string,
    status: IdeaStatus,
  ): Promise<void>;
};

export type IdeaCard = {
  id: string;
  origin?: ContentIdea["origin"];
  title: string;
  summary: string;
  languageId: string;
  platformId: string;
  nicheId: string;
  score: IdeaScoreSnapshot | null;
  reason?: string;
  starter?: boolean;
  saved?: boolean;
  filmingDirection?: string;
  coverage: ContentIdea["coverage"];
};

export type IdeaDetail = IdeaCard & {
  topicId: string;
  origin: ContentIdea["origin"];
  audienceAngle?: string;
  recommendedAction?: string;
  pilotEvidence?: PilotEvidenceBundle;
  evidence: Array<{
    id: string;
    sourceDocumentId: string;
    trendSignalId?: string;
    evidenceType: IdeaEvidence["evidenceType"];
    summary: string;
    limitations?: string;
    observedAt: Date;
    rank: number;
    source: {
      canonicalUrl: string;
      title?: string;
    } | null;
  }>;
};

export type FeedResponse = {
  continueCreating?: TodayProgress["continueCreating"];
  recentlyCompleted?: TodayProgress["recentlyCompleted"];
  items: IdeaCard[];
  nextCursor: string | null;
  fallback: {
    kind:
      "none" | "no_candidates" | "no_eligible_candidates" | "profile_required";
    message: string | null;
  };
  rankingVersion: string;
  profileVersion: number;
  context?: TodayContext;
};

export type SearchResponse = {
  previouslyCreated?: TodayProgress["createdWork"];
  items: IdeaCard[];
  nextCursor: string | null;
  query: string;
};

export type LibraryItem = {
  saved: SavedIdeaRecord;
  status: IdeaStatusEventRecord | null;
  idea: IdeaDetail;
  assets: IdeaAssetRecord[];
};

export type LibraryResponse = {
  items: LibraryItem[];
  nextCursor: string | null;
};

export class DiscoveryService {
  private readonly recommendations: RecommendationService;
  private readonly searchCache = new Map<
    string,
    { at: number; response: SearchResponse }
  >();

  constructor(
    private readonly store: DiscoveryStore,
    private readonly profiles: CreatorProfileService,
    private readonly ideaRanking?: IdeaRankingProvider,
    private readonly ideaGeneration?: IdeaGenerationProvider,
    private readonly pilotEvidence?: PilotEvidenceService | null,
  ) {
    this.recommendations = new RecommendationService(store);
  }

  async creatorWorkspace(creatorId: string) {
    const progress = await this.store.todayProgress(creatorId);
    return {
      continueCreating: progress.continueCreating,
      recentlyCompleted: progress.recentlyCompleted,
    };
  }

  async dailyFeed(
    creatorId: string,
    input: Omit<DiscoveryListInput, "query"> & { surface?: "daily_feed" },
  ): Promise<FeedResponse> {
    const progress = await this.store.todayProgress(creatorId);
    const feed = await this.freshDailyFeed(creatorId, input, progress);
    const saved = new Set(progress.savedIdeaIds);
    return {
      ...feed,
      items: feed.items.map((item) => ({ ...item, saved: saved.has(item.id) })),
      continueCreating: progress.continueCreating.slice(0, 4),
      recentlyCompleted: progress.recentlyCompleted,
    };
  }

  private async freshDailyFeed(
    creatorId: string,
    input: Omit<DiscoveryListInput, "query"> & { surface?: "daily_feed" },
    progress: TodayProgress,
  ): Promise<FeedResponse> {
    const excludedIds = progress.excludedIdeaIds;
    const covered = (idea: {
      id?: string;
      _id?: string;
      title: string;
      nicheId?: string;
      starter?: boolean;
      canonicalKey?: string;
    }) =>
      excludedIds.includes(idea.id ?? idea._id ?? "") ||
      alreadyCovered(idea.title, progress.coveredTitles) ||
      ((idea.starter || idea.canonicalKey?.startsWith(TODAY_STARTER_PREFIX)) &&
        progress.coveredStarterNiches.includes(idea.nicheId ?? ""));
    const profile = await this.profiles.get(creatorId);
    const profileVersion = profile?.profileVersion ?? 0;
    if (
      !profile?.nicheIds.length ||
      !profile.platformIds.length ||
      !profile.languageIds.length ||
      !profile.audience.description.trim()
    ) {
      return {
        items: [],
        nextCursor: null,
        fallback: {
          kind: "profile_required",
          message:
            "Complete your creator profile to receive a personalized feed.",
        },
        rankingVersion: "rec-03-v1",
        profileVersion,
      };
    }
    const context = {
      nicheIds: intersectPreference(profile.nicheIds, input.nicheId),
      platformIds: intersectPreference(profile.platformIds, input.platformId),
      languageIds: intersectPreference(profile.languageIds, input.languageId),
    };
    const profileContext = {
      nicheIds: profile.nicheIds,
      platformIds: profile.platformIds,
      languageIds: profile.languageIds,
    };
    const narrowed = Boolean(
      input.nicheId || input.platformId || input.languageId,
    );
    const feedDate = startOfUtcDay(new Date());
    if (!narrowed) {
      let cursor = input.cursor;
      do {
        const page = await this.store.listRecommendations(
          creatorId,
          feedDate,
          "daily_feed",
          input.limit,
          cursor,
          profileVersion,
        );
        const items = (
          await this.cardsFromRecommendations(page.items, context)
        ).filter((item) => !covered(item));
        if (items.length) {
          return {
            items,
            nextCursor: page.nextCursor,
            fallback: { kind: "none", message: null },
            rankingVersion: page.items[0]?.rankingVersion ?? "rec-03-v1",
            profileVersion,
            context: profileContext,
          };
        }
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
    }

    const dismissedIds = [
      ...new Set([
        ...(await this.store.listDismissedIdeaIds(creatorId)),
        ...excludedIds,
      ]),
    ];
    const ideas = (
      await this.store.listTodayIdeas(context, dismissedIds, 100)
    ).filter((idea) => !covered(idea));
    const candidates = await Promise.all(
      ideas.map(async (idea) => {
        const score = await this.store.findCurrentScore(idea._id);
        return score ? { idea, score } : null;
      }),
    );
    const rankingInput = {
      profile: { creatorId, profileVersion, ...context },
      candidates: candidates.filter((candidate) => candidate !== null),
      dismissedIdeaIds: dismissedIds,
      limit: input.limit,
      feedDate,
    };
    // A request narrowed by explicit filters must not replace the normal feed.
    const result = narrowed
      ? generateRecommendations(rankingInput)
      : await this.recommendations.materialize(rankingInput);
    const rankedCards = await Promise.all(
      result.items.map(async (item) => ({
        ...(await this.card(item.candidate.idea, item.candidate.score)),
        reason: sanitizePublicReason(item.reason),
      })),
    );
    const recent = ideas.filter(
      (idea) =>
        idea.coverage &&
        !idea.coverage.missingEvidence &&
        idea.coverage.sourceCount > 0,
    );
    const items = rankedCards.length
      ? rankedCards
      : recent.length
        ? await Promise.all(
            recent.slice(0, Math.min(input.limit, 3)).map(async (idea) => ({
              ...(await this.card(idea, null)),
              reason: "Matches your saved niche, language and platform.",
            })),
          )
        : (
            await this.starterCards(context, new Set(dismissedIds), input.limit)
          ).filter((idea) => !covered(idea));
    return {
      items,
      nextCursor: null,
      fallback: items.length
        ? { kind: "none", message: null }
        : result.fallback,
      rankingVersion: result.rankingVersion,
      profileVersion,
      context: profileContext,
    };
  }

  private async starterCards(
    context: TodayContext,
    dismissed: Set<string>,
    limit: number,
  ) {
    const cards: IdeaCard[] = [];
    const now = new Date();
    for (const nicheId of context.nicheIds) {
      for (const languageId of context.languageIds) {
        const starter = todayStarter(nicheId, languageId);
        if (!starter) continue;
        for (const platformId of context.platformIds) {
          const canonicalKey = `${TODAY_STARTER_PREFIX}${nicheId}:${languageId}:${platformId}`;
          const ideaId = stableUuid(canonicalKey);
          if (dismissed.has(ideaId)) continue;
          const topicKey = `${TODAY_STARTER_PREFIX}${nicheId}:${languageId}`;
          const topicId = stableUuid(topicKey);
          const idea =
            (await this.store.findIdeaById(ideaId)) ??
            (await this.store.saveGeneratedIdea(
              {
                _id: ideaId,
                topicId,
                canonicalKey,
                title: starter.title,
                summary: starter.filmingDirection,
                recommendedAction: starter.filmingDirection,
                searchText: `${starter.title} ${starter.filmingDirection}`,
                languageId,
                platformId,
                nicheId,
                origin: "manual_search",
                coverage: {
                  sourceCount: 0,
                  signalCount: 0,
                  staleSourceCount: 0,
                  missingEvidence: true,
                  uncertainty: "unavailable",
                },
                createdAt: now,
                updatedAt: now,
              },
              {
                _id: topicId,
                canonicalKey: topicKey,
                canonicalTitle: starter.title,
                nicheIds: [nicheId],
                languageIds: [languageId],
                aliases: [],
                searchText: starter.title,
                createdAt: now,
                updatedAt: now,
              },
            ));
          cards.push({
            ...(await this.card(idea, null)),
            reason: "Matches your saved niche, language and platform.",
          });
          if (cards.length >= Math.min(limit, 3)) return cards;
          // Keep one filming angle per niche in this batch.
          break;
        }
        if (cards.at(-1)?.nicheId === nicheId) break;
      }
    }
    return cards;
  }

  async search(
    input: DiscoveryListInput,
    creatorId?: string,
  ): Promise<SearchResponse> {
    input = { ...input, query: input.query?.trim() || undefined };
    if (!input.query) return { items: [], nextCursor: null, query: "" };
    const [profile, progress, dismissedIds] = creatorId
      ? await Promise.all([
          this.profiles.get(creatorId),
          this.store.todayProgress(creatorId),
          this.store.listDismissedIdeaIds(creatorId),
        ])
      : [null, null, []];
    input = {
      ...input,
      languageId: input.languageId ?? profile?.languageIds[0],
      platformId: input.platformId ?? profile?.platformIds[0],
      nicheId: input.nicheId ?? profile?.nicheIds[0],
    };
    const excluded = new Set(progress?.excludedIdeaIds ?? []);
    const dismissed = new Set(dismissedIds);
    const saved = new Set(progress?.savedIdeaIds ?? []);
    const eligible = (idea: IdeaCard) =>
      !dismissed.has(idea.id) &&
      !excluded.has(idea.id) &&
      !alreadyCovered(idea.title, progress?.coveredTitles ?? []) &&
      !(idea.starter && progress?.coveredStarterNiches.includes(idea.nicheId));
    const run = (page: DiscoveryListInput) => {
      if (
        this.ideaGeneration &&
        ["gemini", "groq"].includes(this.ideaGeneration.name)
      )
        return page.cursor
          ? this.storedSearch(page)
          : this.generatedSearch(
              page,
              creatorId,
              profile,
              progress?.coveredTitles,
            );
      if (
        this.ideaRanking &&
        ["gemini", "groq"].includes(this.ideaRanking.name)
      )
        return this.rankedSearch(page);
      return this.storedSearch(page);
    };
    // Reapply current creator progress even to cached provider results. Scan
    // beyond excluded rows so an all-used page does not hide fresh candidates.
    const items: IdeaCard[] = [];
    let cursor = input.cursor;
    let nextCursor: string | null = null;
    const seen = new Set<string>();
    for (let page = 0; page < 10; page++) {
      const result = await run({
        ...input,
        cursor,
        limit: input.limit - items.length,
      });
      for (const idea of result.items) {
        if (
          items.length < input.limit &&
          eligible(idea) &&
          !seen.has(idea.id)
        ) {
          seen.add(idea.id);
          items.push({ ...idea, saved: saved.has(idea.id) });
        }
      }
      nextCursor = result.nextCursor;
      if (items.length >= input.limit || !nextCursor || nextCursor === cursor)
        break;
      cursor = nextCursor;
    }
    const previouslyCreated: TodayProgress["createdWork"] = [];
    if (input.includeCreated && progress) {
      const terms = searchTerms(input.query ?? "").map(
        (term) => new RegExp(searchTermPattern(term), "iu"),
      );
      for (const work of progress.createdWork) {
        const idea = await this.store.findIdeaById(work.ideaId);
        if (
          idea &&
          canAccessIdea(idea, creatorId) &&
          (!input.languageId || idea.languageId === input.languageId) &&
          (!input.platformId || idea.platformId === input.platformId) &&
          (!input.nicheId || idea.nicheId === input.nicheId) &&
          terms.every((term) =>
            term.test(`${idea.title} ${idea.summary} ${idea.searchText}`),
          )
        )
          previouslyCreated.push(work);
      }
    }
    return { items, nextCursor, query: input.query ?? "", previouslyCreated };
  }

  private async storedSearch(
    input: DiscoveryListInput,
  ): Promise<SearchResponse> {
    const page = await this.store.listIdeas(input);
    return {
      items: await Promise.all(page.items.map((idea) => this.card(idea))),
      nextCursor: page.nextCursor,
      query: input.query ?? "",
    };
  }

  private async generatedSearch(
    input: DiscoveryListInput,
    creatorId?: string,
    profile?: CreatorProfile | null,
    coveredTitles: string[] = [],
  ): Promise<SearchResponse> {
    const ideaGeneration = this.ideaGeneration;
    if (!ideaGeneration)
      throw new BadRequestException("Idea generation is unavailable");
    const references = await this.store.listIdeas({
      languageId: input.languageId,
      platformId: input.platformId,
      nicheId: input.nicheId,
      limit: input.query ? 1 : 12,
    });
    const reference = references.items[0];
    const languageId =
      input.languageId ?? profile?.languageIds[0] ?? reference?.languageId;
    const platformId =
      input.platformId ?? profile?.platformIds[0] ?? reference?.platformId;
    const nicheId = input.nicheId ?? profile?.nicheIds[0] ?? reference?.nicheId;
    if (!languageId || !platformId || !nicheId)
      throw new BadRequestException(
        "Choose your language, platform and focus area in Settings before searching for ideas.",
      );
    const cacheKey = createHash("sha256")
      .update(
        JSON.stringify([
          creatorId ?? "anonymous",
          profile?.profileVersion,
          input.query,
          languageId,
          platformId,
          nicheId,
        ]),
      )
      .digest("hex");
    const cached = this.searchCache.get(cacheKey);
    if (!input.refresh && cached && Date.now() - cached.at < 10 * 60_000) {
      const dismissed = new Set(
        creatorId ? await this.store.listDismissedIdeaIds(creatorId) : [],
      );
      return {
        ...cached.response,
        items: cached.response.items.filter((idea) => !dismissed.has(idea.id)),
      };
    }
    try {
      const generated = await ideaGeneration.generateIdeas({
        query: input.query,
        languageId,
        platformId,
        nicheId,
        count: 5,
        creatorContext:
          [
            profile?.audience.description,
            profile?.contentStyle,
            profile?.creatorGoal,
            coveredTitles.length
              ? `Offer fresh angles rather than repeating these already created ideas: ${coveredTitles.slice(0, 50).join("; ")}`
              : undefined,
            input.refresh && cached?.response.items.length
              ? `Offer different approaches from these prior ideas: ${cached.response.items.map((item) => item.title).join("; ")}`
              : undefined,
          ]
            .filter(Boolean)
            .join(". ") || undefined,
        referenceIdeas: input.query
          ? []
          : references.items.map(toRankingCandidate),
      });
      const now = new Date();
      const ownerKey = creatorId
        ? createHash("sha256").update(creatorId).digest("hex").slice(0, 24)
        : "anonymous";
      const contextKey = createHash("sha256")
        .update(
          JSON.stringify([
            input.query,
            languageId,
            platformId,
            nicheId,
            profile?.profileVersion,
          ]),
        )
        .digest("hex")
        .slice(0, 24);
      const seen = new Set<string>();
      const tokenSets: Set<string>[] = [];
      const distinct = generated.ideas.filter((idea) => {
        const key = `${idea.title} ${idea.recommendedAction}`
          .normalize("NFKC")
          .toLocaleLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim();
        const tokens = new Set(
          key.split(" ").filter((word) => word.length > 1),
        );
        if (
          !key ||
          seen.has(key) ||
          (tokens.size >= 3 &&
            tokenSets.some((previous) => {
              const overlap = [...tokens].filter((word) =>
                previous.has(word),
              ).length;
              return overlap / new Set([...tokens, ...previous]).size >= 0.86;
            }))
        )
          return false;
        seen.add(key);
        tokenSets.push(tokens);
        return true;
      });
      const ideas = await Promise.all(
        distinct.slice(0, 5).map((idea) => {
          const angleKey = createHash("sha256")
            .update(
              `${idea.title.trim().toLowerCase()}|${idea.recommendedAction.trim().toLowerCase()}`,
            )
            .digest("hex")
            .slice(0, 24);
          const topicKey = `creator-topic:${ownerKey}:${contextKey}:${angleKey}`;
          const topic: ContentTopic = {
            _id: stableUuid(topicKey),
            canonicalKey: topicKey,
            canonicalTitle: idea.title,
            languageIds: [languageId],
            nicheIds: [nicheId],
            aliases: [],
            searchText: idea.title.toLowerCase(),
            createdAt: now,
            updatedAt: now,
          };
          return this.store.saveGeneratedIdea(
            {
              _id: stableUuid(`ai-idea|${ownerKey}|${contextKey}|${angleKey}`),
              topicId: topic._id,
              title: idea.title,
              summary: idea.summary,
              languageId,
              platformId,
              nicheId,
              origin: "generated_variant",
              audienceAngle: idea.audienceAngle,
              recommendedAction: idea.recommendedAction,
              canonicalKey: `ai:owner:${ownerKey}:${contextKey}:${angleKey}`,
              searchText:
                `${idea.title} ${idea.summary} ${idea.audienceAngle}`.toLowerCase(),
              coverage: {
                sourceCount: 0,
                signalCount: 0,
                staleSourceCount: 0,
                missingEvidence: true,
                uncertainty: "unavailable",
              },
              createdAt: now,
              updatedAt: now,
            },
            topic,
          );
        }),
      );
      const dismissed = new Set(
        creatorId ? await this.store.listDismissedIdeaIds(creatorId) : [],
      );
      const previous = new Set(
        input.refresh ? cached?.response.items.map((item) => item.id) : [],
      );
      const response = {
        items: await Promise.all(
          ideas
            .filter(
              (idea) => !dismissed.has(idea._id) && !previous.has(idea._id),
            )
            .map(async (idea) => ({
              ...(await this.card(idea)),
              reason: input.query
                ? "AI-generated for your search."
                : "Created from your direction and creator context.",
            })),
        ),
        nextCursor: null,
        query: input.query ?? "",
      };
      if (this.searchCache.size >= 200)
        this.searchCache.delete(this.searchCache.keys().next().value!);
      this.searchCache.set(cacheKey, { at: Date.now(), response });
      return response;
    } catch {
      const fallback = await this.storedSearch(input);
      if (!fallback.items.length)
        throw new ServiceUnavailableException(
          "We couldn’t create ideas right now. Your search is saved in this page; please try again shortly.",
        );
      return fallback;
    }
  }

  private async rankedSearch(
    input: DiscoveryListInput,
  ): Promise<SearchResponse> {
    const ideaRanking = this.ideaRanking;
    if (!ideaRanking)
      throw new BadRequestException("Idea ranking is unavailable");
    const candidatePage = await this.store.listIdeas({
      query: input.query,
      languageId: input.languageId,
      platformId: input.platformId,
      nicheId: input.nicheId,
      limit: 100,
    });
    if (!candidatePage.items.length)
      return { items: [], nextCursor: null, query: input.query ?? "" };

    let rankedIds: string[];
    let reasons: Record<string, string>;
    try {
      const ranked = await ideaRanking.rankIdeas({
        query: input.query,
        languageId: input.languageId,
        platformId: input.platformId,
        nicheId: input.nicheId,
        candidates: candidatePage.items.map(toRankingCandidate),
      });
      rankedIds = ranked.result.rankedIds;
      reasons = ranked.result.reasons;
    } catch {
      // An offset issued by ranked search cannot be used as a store cursor.
      if (!input.cursor) return this.storedSearch(input);
      rankedIds = [];
      reasons = {};
    }

    const byId = new Map(candidatePage.items.map((idea) => [idea._id, idea]));
    const ordered = [
      ...rankedIds
        .map((id) => byId.get(id))
        .filter((idea): idea is ContentIdea => Boolean(idea)),
      ...candidatePage.items.filter((idea) => !rankedIds.includes(idea._id)),
    ];
    const start = input.cursor ? decodeIdeaRankingCursor(input.cursor) : 0;
    if (start > ordered.length) throw new BadRequestException("Invalid cursor");
    const page = ordered.slice(start, start + input.limit);
    return {
      items: await Promise.all(
        page.map(async (idea) => {
          const card = await this.card(idea);
          const reason = reasons[idea._id];
          return reason
            ? { ...card, reason: sanitizePublicReason(reason) }
            : card;
        }),
      ),
      nextCursor:
        start + input.limit < ordered.length
          ? encodeIdeaRankingCursor(start + input.limit)
          : null,
      query: input.query ?? "",
    };
  }

  async detail(ideaId: string, creatorId?: string): Promise<IdeaDetail> {
    const idea = await this.store.findIdeaById(ideaId);
    if (!idea || !canAccessIdea(idea, creatorId))
      throw new NotFoundException("Idea not found");
    const [card, evidence, pilotEvidence] = await Promise.all([
      this.card(idea),
      this.store.listEvidence(ideaId, 10),
      creatorId ? this.pilotEvidence?.forIdea(creatorId, idea) : undefined,
    ]);
    return {
      ...card,
      topicId: idea.topicId,
      origin: idea.origin,
      ...(pilotEvidence ? { pilotEvidence } : {}),
      ...(idea.audienceAngle ? { audienceAngle: idea.audienceAngle } : {}),
      ...(idea.recommendedAction
        ? { recommendedAction: idea.recommendedAction }
        : {}),
      evidence: await Promise.all(
        evidence.map(async (item) => {
          const source = await this.store.findSourceDocument(
            item.sourceDocumentId,
          );
          return {
            id: item._id,
            sourceDocumentId: item.sourceDocumentId,
            ...(item.trendSignalId
              ? { trendSignalId: item.trendSignalId }
              : {}),
            evidenceType: item.evidenceType,
            summary: item.summary,
            ...(item.limitations ? { limitations: item.limitations } : {}),
            observedAt: item.observedAt,
            rank: item.rank,
            source: source
              ? {
                  canonicalUrl: source.canonicalUrl,
                  ...(source.title ? { title: source.title } : {}),
                }
              : null,
          };
        }),
      ),
    };
  }

  async restoreDismissedIdea(creatorId: string, ideaId: string) {
    await this.requireIdea(ideaId, creatorId);
    const history = await this.store.listIdeaStatusEvents(creatorId, ideaId);
    const ordered = [...history].sort(
      (a, b) =>
        b.occurredAt.getTime() - a.occurredAt.getTime() ||
        b._id.localeCompare(a._id),
    );
    if (ordered[0]?.status !== "dismissed") return { ideaId, restored: true };
    const previous =
      ordered.find((event) => event.status !== "dismissed")?.status ??
      "planned";
    await this.store.updateRecommendationAction(
      creatorId,
      ideaId,
      "save",
      startOfUtcDay(new Date()),
    );
    const now = new Date(
      Math.max(Date.now(), ordered[0]!.occurredAt.getTime() + 1),
    );
    await this.store.appendIdeaStatus({
      _id: randomUUID(),
      creatorId,
      ideaId,
      status: previous,
      occurredAt: now,
      source: "user",
      note: "Dismissal undone",
      createdAt: now,
      updatedAt: now,
    });
    if (previous === "saved") await this.store.saveIdea(creatorId, ideaId);
    return { ideaId, restored: true };
  }

  async updateIdeaAction(
    creatorId: string,
    ideaId: string,
    action: "save" | "dismiss",
  ) {
    const idea = await this.store.findIdeaById(ideaId);
    if (!idea || !canAccessIdea(idea, creatorId))
      throw new NotFoundException("Idea not found");
    const feedDate = startOfUtcDay(new Date());
    const updated = await this.store.updateRecommendationAction(
      creatorId,
      ideaId,
      action,
      feedDate,
    );
    if (action === "save") {
      const { saved } = await this.saveIdea(creatorId, ideaId);
      return {
        ideaId,
        action,
        savedAt: (updated?.savedAt ?? saved.savedAt).toISOString(),
        dismissedAt: null,
      };
    }
    const event = await this.transitionIdeaStatus(
      creatorId,
      ideaId,
      "dismissed",
    );
    await this.store.removeSavedIdea(creatorId, ideaId);
    return {
      ideaId,
      action,
      savedAt: updated?.savedAt?.toISOString() ?? null,
      dismissedAt: (updated?.dismissedAt ?? event.occurredAt).toISOString(),
    };
  }

  async saveIdea(creatorId: string, ideaId: string, bookmarkLabel?: string) {
    await this.requireIdea(ideaId, creatorId);
    const saved = await this.store.saveIdea(creatorId, ideaId, bookmarkLabel);
    const current = await this.store.getCurrentIdeaStatus(creatorId, ideaId);
    if (!current || current.status === "dismissed")
      await this.transitionIdeaStatus(creatorId, ideaId, "saved");
    return this.libraryItem(saved);
  }

  async removeSavedIdea(creatorId: string, ideaId: string) {
    await this.requireIdea(ideaId, creatorId);
    const removed = await this.store.removeSavedIdea(creatorId, ideaId);
    if (!removed) throw new NotFoundException("Saved idea not found");
    return { ideaId, removed: true };
  }

  async transitionIdeaStatus(
    creatorId: string,
    ideaId: string,
    status: IdeaStatus,
    note?: string,
  ) {
    await this.requireIdea(ideaId, creatorId);
    const current = await this.store.getCurrentIdeaStatus(creatorId, ideaId);
    if (current?.status === status) return current;
    if (!isAllowedStatusTransition(current?.status, status)) {
      throw new BadRequestException(
        `Invalid idea status transition from ${current?.status ?? "none"} to ${status}`,
      );
    }
    const now = new Date(
      Math.max(Date.now(), (current?.occurredAt.getTime() ?? 0) + 1),
    );
    const event: IdeaStatusEventRecord = {
      _id: randomUUID(),
      creatorId,
      ideaId,
      status,
      occurredAt: now,
      source: "user",
      ...(note ? { note } : {}),
      createdAt: now,
      updatedAt: now,
    };
    const saved = await this.store.appendIdeaStatus(event);
    await this.store.setSavedIdeaStatus(creatorId, ideaId, status);
    return saved;
  }

  async status(creatorId: string, ideaId: string) {
    await this.requireIdea(ideaId, creatorId);
    return {
      current: await this.store.getCurrentIdeaStatus(creatorId, ideaId),
      history: await this.store.listIdeaStatusEvents(creatorId, ideaId),
    };
  }

  async library(
    creatorId: string,
    input: { limit: number; cursor?: string; status?: IdeaStatus },
  ): Promise<LibraryResponse> {
    const page = await this.store.listSavedIdeas(
      creatorId,
      input.limit,
      input.cursor,
      input.status,
    );
    return {
      items: await Promise.all(
        page.items.map((saved) => this.libraryItem(saved)),
      ),
      nextCursor: page.nextCursor,
    };
  }

  private async requireIdea(ideaId: string, creatorId?: string) {
    const idea = await this.store.findIdeaById(ideaId);
    if (!idea || !canAccessIdea(idea, creatorId))
      throw new NotFoundException("Idea not found");
    return idea;
  }

  private async libraryItem(saved: SavedIdeaRecord): Promise<LibraryItem> {
    const [idea, status, assets] = await Promise.all([
      this.detail(saved.ideaId, saved.creatorId),
      this.store.getCurrentIdeaStatus(saved.creatorId, saved.ideaId),
      this.store.listIdeaAssets(saved.creatorId, saved.ideaId),
    ]);
    return { saved, status, idea, assets };
  }

  async startDraft(creatorId: string, ideaId: string) {
    const idea = await this.store.findIdeaById(ideaId);
    if (!idea || !canAccessIdea(idea, creatorId))
      throw new NotFoundException("Idea not found");
    const operationId = `draft:${creatorId}:${ideaId}`;
    return {
      operationId,
      ideaId,
      status: "queued" as const,
      languageContext: buildLanguagePromptContext({
        language: idea.languageId,
        platform: idea.platformId,
        fallback: "explicit_choice_only",
      }),
    };
  }

  private async cardsFromRecommendations(
    records: RecommendationRecord[],
    context: TodayContext,
  ) {
    return (
      await Promise.all(
        records.map(async (record) => {
          const idea = await this.store.findIdeaById(record.ideaId);
          if (
            !idea ||
            idea.origin === "generated_variant" ||
            !matchesTodayContext(idea, context)
          )
            return null;
          const card = await this.card(idea);
          return { ...card, reason: sanitizePublicReason(record.reason) };
        }),
      )
    ).filter((card): card is IdeaCard & { reason: string } => Boolean(card));
  }

  private async card(
    idea: ContentIdea,
    score?: IdeaScoreSnapshot | null,
  ): Promise<IdeaCard> {
    return {
      id: idea._id,
      ...(idea.origin === "generated_variant" && { origin: idea.origin }),
      ...(idea.canonicalKey?.startsWith(TODAY_STARTER_PREFIX) && {
        starter: true,
      }),
      ...(idea.recommendedAction && {
        filmingDirection: idea.recommendedAction,
      }),
      title: idea.title,
      summary: idea.summary,
      languageId: idea.languageId,
      platformId: idea.platformId,
      nicheId: idea.nicheId,
      score:
        score === undefined
          ? await this.store.findCurrentScore(idea._id)
          : score,
      coverage: idea.coverage ?? {
        sourceCount: 0,
        signalCount: 0,
        staleSourceCount: 0,
        missingEvidence: true,
        uncertainty: "unavailable",
      },
    };
  }
}

function canAccessIdea(idea: ContentIdea, creatorId?: string) {
  if (!idea.canonicalKey.startsWith("ai:owner:")) return true;
  const ownerKey = creatorId
    ? createHash("sha256").update(creatorId).digest("hex").slice(0, 24)
    : "anonymous";
  return idea.canonicalKey.startsWith(`ai:owner:${ownerKey}:`);
}

export class InMemoryDiscoveryStore implements DiscoveryStore {
  readonly ideas = new Map<string, ContentIdea>();
  readonly scores = new Map<string, IdeaScoreSnapshot>();
  readonly evidence = new Map<string, IdeaEvidence>();
  readonly sources = new Map<string, IdeaSourceDocument>();
  readonly recommendations = new Map<string, RecommendationRecord>();
  readonly savedIdeas = new Map<string, SavedIdeaRecord>();
  readonly statusEvents = new Map<string, IdeaStatusEventRecord[]>();
  readonly assets = new Map<string, IdeaAssetRecord>();
  videoStore?: VideoStore;
  async todayProgress(creatorId: string) {
    const projects = [];
    if (this.videoStore) {
      let after;
      for (;;) {
        const page = await this.videoStore.projectsPage(creatorId, after);
        projects.push(...page);
        if (page.length < 21) break;
        const last = page.at(-1)!;
        after = { createdAt: last.createdAt, id: last._id };
      }
    }
    const completed = this.videoStore
      ? (
          await Promise.all(
            projects.map(async (p) =>
              (await this.videoStore!.projectExports(creatorId, p._id))
                .filter((e) => e.status === "succeeded")
                .map((e) => ({
                  ideaId: p.script.ideaId,
                  projectId: p._id,
                  updatedAt: e.updatedAt,
                })),
            ),
          )
        ).flat()
      : [];
    return buildTodayProgress({
      scripts: [...this.assets.values()].filter(
        (a) => a.creatorId === creatorId && a.assetType === "script",
      ),
      projects,
      completed,
      titles: [...this.ideas.values()].map((i) => ({
        _id: i._id,
        title: i.title,
        canonicalKey: i.canonicalKey,
      })),
      savedIdeaIds: [...this.savedIdeas.values()]
        .filter((s) => s.creatorId === creatorId && !s.deletedAt)
        .map((s) => s.ideaId),
    });
  }
  recordGenerationAssets(assets: GenerationAsset[]) {
    for (const asset of assets) this.assets.set(asset._id, { ...asset });
  }
  removeGenerationAssets(generationId: string) {
    for (const [id, asset] of this.assets)
      if (asset.generationId === generationId) this.assets.delete(id);
  }

  async listIdeas(input: DiscoveryListInput) {
    const terms = searchTerms(input.query ?? "").map(
      (term) => new RegExp(searchTermPattern(term), "iu"),
    );
    const items = [...this.ideas.values()]
      .filter((idea) => !idea.canonicalKey?.startsWith(TODAY_STARTER_PREFIX))
      .filter((idea) => idea.origin !== "generated_variant")
      .filter(
        (idea) => !input.languageId || idea.languageId === input.languageId,
      )
      .filter(
        (idea) => !input.platformId || idea.platformId === input.platformId,
      )
      .filter((idea) => !input.nicheId || idea.nicheId === input.nicheId)
      .filter((idea) =>
        terms.every((term) =>
          term.test(`${idea.title} ${idea.summary} ${idea.searchText}`),
        ),
      )
      .sort((left, right) => left._id.localeCompare(right._id));
    return pageById(items, input.limit, input.cursor);
  }

  async listTodayIdeas(
    context: TodayContext,
    dismissedIds: string[],
    limit: number,
  ) {
    const dismissed = new Set(dismissedIds);
    return [...this.ideas.values()]
      .filter(
        (idea) =>
          matchesTodayContext(idea, context) &&
          idea.origin !== "generated_variant" &&
          !idea.canonicalKey?.startsWith(TODAY_STARTER_PREFIX) &&
          !dismissed.has(idea._id),
      )
      .sort(
        (a, b) =>
          b.updatedAt.getTime() - a.updatedAt.getTime() ||
          a._id.localeCompare(b._id),
      )
      .slice(0, limit);
  }

  readonly generatedTopics = new Map<string, ContentTopic>();
  async saveGeneratedIdea(idea: ContentIdea, topic?: ContentTopic) {
    if (topic) this.generatedTopics.set(topic._id, topic);
    const existing = [...this.ideas.values()].find(
      (candidate) => candidate.canonicalKey === idea.canonicalKey,
    );
    if (existing) return existing;
    this.ideas.set(idea._id, idea);
    return idea;
  }

  async findIdeaById(ideaId: string) {
    return this.ideas.get(ideaId) ?? null;
  }
  async findCurrentScore(ideaId: string) {
    return (
      [...this.scores.values()].find(
        (score) => score.ideaId === ideaId && score.isCurrent,
      ) ?? null
    );
  }
  async listEvidence(ideaId: string, limit: number) {
    return [...this.evidence.values()]
      .filter((item) => item.ideaId === ideaId)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit);
  }
  async findSourceDocument(sourceDocumentId: string) {
    return this.sources.get(sourceDocumentId) ?? null;
  }
  async upsert(record: RecommendationRecord) {
    const existing = this.recommendations.get(record._id);
    const saved = existing
      ? {
          ...existing,
          ...record,
          seenAt: existing.seenAt,
          openedAt: existing.openedAt,
          savedAt: existing.savedAt,
          dismissedAt: existing.dismissedAt,
        }
      : record;
    this.recommendations.set(record._id, saved);
    return saved;
  }
  async listRecommendations(
    creatorId: string,
    feedDate: Date,
    surface: "daily_feed" | "search",
    limit: number,
    cursor?: string,
    profileVersion?: number,
  ) {
    const items = [...this.recommendations.values()]
      .filter(
        (record) =>
          record.creatorId === creatorId &&
          record.surface === surface &&
          record.feedDate.getTime() === feedDate.getTime() &&
          (profileVersion === undefined ||
            record.profileVersion === profileVersion) &&
          !record.dismissedAt,
      )
      .sort((a, b) => a.rank - b.rank || a._id.localeCompare(b._id));
    const start = cursor
      ? recommendationStartIndex(items, decodeRecommendationCursor(cursor))
      : 0;
    const page = items.slice(start, start + limit);
    return {
      items: page,
      nextCursor:
        start + limit < items.length
          ? encodeRecommendationCursor(page.at(-1)!)
          : null,
    };
  }
  async listDismissedIdeaIds(creatorId: string) {
    const dismissed = new Set(
      [...this.recommendations.values()]
        .filter(
          (record) => record.creatorId === creatorId && record.dismissedAt,
        )
        .map((record) => record.ideaId),
    );
    for (const events of this.statusEvents.values()) {
      const event = events.at(-1);
      if (event?.creatorId !== creatorId) continue;
      if (event.status === "dismissed") dismissed.add(event.ideaId);
      else dismissed.delete(event.ideaId);
    }
    return [...dismissed];
  }
  async updateRecommendationAction(
    creatorId: string,
    ideaId: string,
    action: "save" | "dismiss",
    feedDate: Date,
  ) {
    const record = [...this.recommendations.values()].find(
      (item) =>
        item.creatorId === creatorId &&
        item.ideaId === ideaId &&
        item.feedDate.getTime() === feedDate.getTime() &&
        item.surface === "daily_feed",
    );
    if (!record) return null;
    const updated = {
      ...record,
      updatedAt: new Date(),
      ...(action === "save"
        ? { savedAt: new Date(), dismissedAt: null }
        : { dismissedAt: new Date() }),
    };
    this.recommendations.set(record._id, updated);
    return updated;
  }

  async saveIdea(creatorId: string, ideaId: string, bookmarkLabel?: string) {
    const key = `${creatorId}:${ideaId}`;
    const existing = this.savedIdeas.get(key);
    const now = new Date();
    const record: SavedIdeaRecord = existing
      ? {
          ...existing,
          savedAt: existing.savedAt,
          deletedAt: null,
          updatedAt: now,
          ...(bookmarkLabel ? { bookmarkLabel } : {}),
        }
      : {
          _id: `saved:${creatorId}:${ideaId}`,
          creatorId,
          ideaId,
          savedAt: now,
          ...(bookmarkLabel ? { bookmarkLabel } : {}),
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
    this.savedIdeas.set(key, record);
    return record;
  }

  async removeSavedIdea(creatorId: string, ideaId: string) {
    const key = `${creatorId}:${ideaId}`;
    const existing = this.savedIdeas.get(key);
    if (!existing || existing.deletedAt) return null;
    const record = {
      ...existing,
      deletedAt: new Date(),
      updatedAt: new Date(),
    };
    this.savedIdeas.set(key, record);
    return record;
  }

  async listSavedIdeas(
    creatorId: string,
    limit: number,
    cursor?: string,
    status?: IdeaStatus,
  ) {
    let items = [...this.savedIdeas.values()]
      .filter((item) => item.creatorId === creatorId && !item.deletedAt)
      .filter((item) => !status || item.currentStatus === status)
      .sort(
        (a, b) =>
          b.updatedAt.getTime() - a.updatedAt.getTime() ||
          b._id.localeCompare(a._id),
      );
    if (cursor) {
      const decoded = decodeSavedIdeaCursor(cursor);
      items = items.filter(
        (item) =>
          item.updatedAt < decoded.updatedAt ||
          (item.updatedAt.getTime() === decoded.updatedAt.getTime() &&
            item._id < decoded.id),
      );
    }
    const page = items.slice(0, limit);
    return {
      items: page,
      nextCursor:
        page.length && page.length < items.length
          ? encodeSavedIdeaCursor(page.at(-1)!)
          : null,
    };
  }

  async getCurrentIdeaStatus(creatorId: string, ideaId: string) {
    return (
      (this.statusEvents.get(`${creatorId}:${ideaId}`) ?? []).at(-1) ?? null
    );
  }
  async listIdeaStatusEvents(creatorId: string, ideaId: string) {
    return [...(this.statusEvents.get(`${creatorId}:${ideaId}`) ?? [])];
  }
  async appendIdeaStatus(event: IdeaStatusEventRecord) {
    const key = `${event.creatorId}:${event.ideaId}`;
    const events = this.statusEvents.get(key) ?? [];
    events.push(event);
    this.statusEvents.set(key, events);
    return event;
  }
  async listIdeaAssets(creatorId: string, ideaId: string) {
    return [...this.assets.values()].filter(
      (asset) => asset.creatorId === creatorId && asset.ideaId === ideaId,
    );
  }
  async setSavedIdeaStatus(
    creatorId: string,
    ideaId: string,
    status: IdeaStatus,
  ) {
    const item = this.savedIdeas.get(`${creatorId}:${ideaId}`);
    if (item)
      this.savedIdeas.set(`${creatorId}:${ideaId}`, {
        ...item,
        currentStatus: status,
        updatedAt: new Date(),
      });
  }
}

export class MongoDiscoveryStore implements DiscoveryStore {
  todayProgress(creatorId: string) {
    return mongoTodayProgress(this.db, creatorId);
  }
  constructor(private readonly db: Db) {}

  async listIdeas(input: DiscoveryListInput) {
    const filter: Record<string, unknown> = {
      deletedAt: null,
      canonicalKey: { $not: /^today-starter:/ },
      origin: { $ne: "generated_variant" },
    };
    if (input.languageId) filter.languageId = input.languageId;
    if (input.platformId) filter.platformId = input.platformId;
    if (input.nicheId) filter.nicheId = input.nicheId;
    const terms = searchTerms(input.query ?? "");
    if (terms.length) {
      filter.$and = terms.map((term) => ({
        $or: ["title", "summary", "searchText"].map((field) => ({
          [field]: { $regex: searchTermPattern(term), $options: "i" },
        })),
      }));
    }
    if (input.cursor) filter._id = { $gt: decodeCursor(input.cursor) };
    const items = await this.db
      .collection<ContentIdea>("content_ideas")
      .find(filter as Filter<ContentIdea>)
      .sort({ _id: 1 })
      .limit(input.limit + 1)
      .toArray();
    const hasNext = items.length > input.limit;
    const page = hasNext ? items.slice(0, input.limit) : items;
    return {
      items: page,
      nextCursor: hasNext ? encodeCursor(page.at(-1)!._id) : null,
    };
  }

  async listTodayIdeas(
    context: TodayContext,
    dismissedIds: string[],
    limit: number,
  ) {
    return this.db
      .collection<ContentIdea>("content_ideas")
      .find({
        deletedAt: null,
        nicheId: { $in: context.nicheIds },
        languageId: { $in: context.languageIds },
        platformId: { $in: context.platformIds },
        origin: { $ne: "generated_variant" },
        canonicalKey: { $not: /^today-starter:/ },
        _id: { $nin: dismissedIds },
      } as Filter<ContentIdea>)
      .sort({ updatedAt: -1, _id: 1 })
      .limit(limit)
      .toArray();
  }

  async saveGeneratedIdea(idea: ContentIdea, topic?: ContentTopic) {
    if (topic) {
      const persisted = await this.db
        .collection<ContentTopic>("content_topics")
        .findOneAndUpdate(
          { canonicalKey: topic.canonicalKey },
          { $setOnInsert: topic },
          { upsert: true, returnDocument: "after" },
        );
      if (!persisted) throw new Error("Could not persist generated topic");
      idea = { ...idea, topicId: persisted._id };
    }
    await this.db.collection<ContentIdea>("content_ideas").updateOne(
      {
        canonicalKey: idea.canonicalKey,
        deletedAt: null,
      } as Filter<ContentIdea>,
      { $setOnInsert: idea },
      { upsert: true },
    );
    return (
      (await this.db.collection<ContentIdea>("content_ideas").findOne({
        canonicalKey: idea.canonicalKey,
        deletedAt: null,
      } as Filter<ContentIdea>)) ?? idea
    );
  }
  findIdeaById(ideaId: string) {
    return this.db
      .collection<ContentIdea>("content_ideas")
      .findOne({ _id: ideaId, deletedAt: null } as Filter<ContentIdea>);
  }
  findCurrentScore(ideaId: string) {
    return this.db
      .collection<IdeaScoreSnapshot>("idea_scores")
      .findOne({ ideaId, isCurrent: true });
  }
  listEvidence(ideaId: string, limit: number) {
    return this.db
      .collection<IdeaEvidence>("idea_evidence")
      .find({ ideaId })
      .sort({ rank: 1, observedAt: -1 })
      .limit(limit)
      .toArray();
  }
  findSourceDocument(sourceDocumentId: string) {
    return this.db
      .collection<IdeaSourceDocument>("source_documents")
      .findOne({ _id: sourceDocumentId });
  }
  async upsert(record: RecommendationRecord) {
    const collection = this.db.collection<RecommendationRecord>(
      "idea_recommendations",
    );
    await collection.updateOne(
      {
        creatorId: record.creatorId,
        ideaId: record.ideaId,
        feedDate: record.feedDate,
        surface: record.surface,
      },
      {
        $set: {
          rank: record.rank,
          scoreSnapshotId: record.scoreSnapshotId,
          profileVersion: record.profileVersion,
          rankingVersion: record.rankingVersion,
          reason: record.reason,
          updatedAt: record.updatedAt,
        },
        $setOnInsert: {
          _id: record._id,
          creatorId: record.creatorId,
          ideaId: record.ideaId,
          feedDate: record.feedDate,
          surface: record.surface,
          createdAt: record.createdAt,
        },
      },
      { upsert: true },
    );
    const saved = await collection.findOne({
      creatorId: record.creatorId,
      ideaId: record.ideaId,
      feedDate: record.feedDate,
      surface: record.surface,
    });
    if (!saved)
      throw new Error("Recommendation could not be read after upsert");
    return saved;
  }
  async listRecommendations(
    creatorId: string,
    feedDate: Date,
    surface: "daily_feed" | "search",
    limit: number,
    cursor?: string,
    profileVersion?: number,
  ) {
    const filter: Record<string, unknown> = {
      creatorId,
      feedDate,
      surface,
      ...(profileVersion === undefined ? {} : { profileVersion }),
      $and: [
        { $or: [{ dismissedAt: null }, { dismissedAt: { $exists: false } }] },
      ],
    };
    if (cursor) {
      filter.$and = [
        ...(filter.$and as unknown[]),
        recommendationCursorFilter(decodeRecommendationCursor(cursor)),
      ];
    }
    const items = await this.db
      .collection<RecommendationRecord>("idea_recommendations")
      .find(filter)
      .sort({ rank: 1, _id: 1 })
      .limit(limit + 1)
      .toArray();
    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    return {
      items: page,
      nextCursor: hasNext ? encodeRecommendationCursor(page.at(-1)!) : null,
    };
  }
  async listDismissedIdeaIds(creatorId: string) {
    const [records, events] = await Promise.all([
      this.db
        .collection<RecommendationRecord>("idea_recommendations")
        .find({ creatorId, dismissedAt: { $ne: null } })
        .project<{ ideaId: string }>({ _id: 0, ideaId: 1 })
        .toArray(),
      this.db
        .collection<IdeaStatusEventRecord>("idea_status_events")
        .aggregate<{ _id: string; status: IdeaStatus }>([
          { $match: { creatorId } },
          { $sort: { ideaId: 1, occurredAt: -1, _id: -1 } },
          { $group: { _id: "$ideaId", status: { $first: "$status" } } },
        ])
        .toArray(),
    ]);
    const dismissed = new Set(records.map(({ ideaId }) => ideaId));
    for (const event of events) {
      if (event.status === "dismissed") dismissed.add(event._id);
      else dismissed.delete(event._id);
    }
    return [...dismissed];
  }
  async updateRecommendationAction(
    creatorId: string,
    ideaId: string,
    action: "save" | "dismiss",
    feedDate: Date,
  ) {
    const collection = this.db.collection<RecommendationRecord>(
      "idea_recommendations",
    );
    const now = new Date();
    await collection.updateOne(
      { creatorId, ideaId, feedDate, surface: "daily_feed" },
      {
        $set: {
          updatedAt: now,
          ...(action === "save"
            ? { savedAt: now, dismissedAt: null }
            : { dismissedAt: now }),
        },
      },
    );
    return collection.findOne(
      { creatorId, ideaId, feedDate, surface: "daily_feed" },
      { sort: { updatedAt: -1 } },
    );
  }

  async saveIdea(creatorId: string, ideaId: string, bookmarkLabel?: string) {
    const collection = this.db.collection<SavedIdeaRecord>("saved_ideas");
    const now = new Date();
    await collection.updateOne(
      { creatorId, ideaId },
      {
        $set: {
          savedAt: now,
          deletedAt: null,
          updatedAt: now,
          ...(bookmarkLabel ? { bookmarkLabel } : {}),
        },
        $setOnInsert: { _id: randomUUID(), creatorId, ideaId, createdAt: now },
      },
      { upsert: true },
    );
    const record = await collection.findOne({ creatorId, ideaId });
    if (!record) throw new Error("Saved idea could not be read after upsert");
    return record;
  }

  async removeSavedIdea(creatorId: string, ideaId: string) {
    const now = new Date();
    return this.db
      .collection<SavedIdeaRecord>("saved_ideas")
      .findOneAndUpdate(
        { creatorId, ideaId, deletedAt: null },
        { $set: { deletedAt: now, updatedAt: now } },
        { returnDocument: "after" },
      );
  }

  async listSavedIdeas(
    creatorId: string,
    limit: number,
    cursor?: string,
    status?: IdeaStatus,
  ) {
    const filter: Record<string, unknown> = { creatorId, deletedAt: null };
    if (status) filter.currentStatus = status;
    if (cursor) {
      const decoded = decodeSavedIdeaCursor(cursor);
      filter.$or = [
        { updatedAt: { $lt: decoded.updatedAt } },
        { updatedAt: decoded.updatedAt, _id: { $lt: decoded.id } },
      ];
    }
    const items = await this.db
      .collection<SavedIdeaRecord>("saved_ideas")
      .find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .limit(limit + 1)
      .toArray();
    const hasNext = items.length > limit;
    const page = hasNext ? items.slice(0, limit) : items;
    return {
      items: page,
      nextCursor: hasNext ? encodeSavedIdeaCursor(page.at(-1)!) : null,
    };
  }

  async getCurrentIdeaStatus(creatorId: string, ideaId: string) {
    return this.db
      .collection<IdeaStatusEventRecord>("idea_status_events")
      .findOne({ creatorId, ideaId }, { sort: { occurredAt: -1, _id: -1 } });
  }
  async listIdeaStatusEvents(creatorId: string, ideaId: string) {
    return this.db
      .collection<IdeaStatusEventRecord>("idea_status_events")
      .find({ creatorId, ideaId })
      .sort({ occurredAt: 1, _id: 1 })
      .toArray();
  }
  async appendIdeaStatus(event: IdeaStatusEventRecord) {
    await this.db
      .collection<IdeaStatusEventRecord>("idea_status_events")
      .insertOne(event);
    return event;
  }
  async listIdeaAssets(creatorId: string, ideaId: string) {
    return this.db
      .collection<IdeaAssetRecord>("idea_assets")
      .find({ creatorId, ideaId, isCurrent: true } as Filter<IdeaAssetRecord>)
      .sort({ createdAt: -1 })
      .toArray();
  }
  async setSavedIdeaStatus(
    creatorId: string,
    ideaId: string,
    status: IdeaStatus,
  ) {
    await this.db
      .collection<SavedIdeaRecord>("saved_ideas")
      .updateOne(
        { creatorId, ideaId },
        { $set: { currentStatus: status, updatedAt: new Date() } },
      );
  }
}

function isAllowedStatusTransition(
  current: IdeaStatus | undefined,
  next: IdeaStatus,
) {
  if (!current) return next === "saved" || next === "dismissed";
  if (current === next) return true;
  if (current === "published") return false;
  if (next === "published") return current === "scripted";
  if (next === "dismissed") return true;
  if (next === "saved") return current === "dismissed";
  return (
    (current === "saved" && next === "planned") ||
    (current === "planned" && next === "scripted")
  );
}

function encodeSavedIdeaCursor(
  record: Pick<SavedIdeaRecord, "updatedAt" | "_id">,
) {
  return Buffer.from(
    JSON.stringify({
      updatedAt: record.updatedAt.toISOString(),
      id: record._id,
    }),
    "utf8",
  ).toString("base64url");
}

function decodeSavedIdeaCursor(value: string) {
  try {
    const decoded = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as { updatedAt?: string; id?: string };
    const updatedAt = new Date(decoded.updatedAt ?? "");
    if (!decoded.id || Number.isNaN(updatedAt.getTime()))
      throw new Error("invalid");
    return { updatedAt, id: decoded.id };
  } catch {
    throw new BadRequestException("Invalid cursor");
  }
}

function intersectPreference(ids: string[], requested?: string) {
  return requested ? ids.filter((id) => id === requested) : ids;
}

function matchesTodayContext(idea: ContentIdea, context: TodayContext) {
  return (
    context.nicheIds.includes(idea.nicheId) &&
    context.platformIds.includes(idea.platformId) &&
    context.languageIds.includes(idea.languageId)
  );
}

function pageById<T extends { _id: string }>(
  items: T[],
  limit: number,
  cursor?: string,
): DiscoveryPage<T> {
  const cursorIndex = cursor
    ? items.findIndex((item) => item._id === decodeCursor(cursor))
    : -1;
  if (cursor && cursorIndex < 0)
    throw new BadRequestException("Invalid cursor");
  const start = cursor ? cursorIndex + 1 : 0;
  const page = items.slice(start, start + limit);
  return {
    items: page,
    nextCursor:
      start + limit < items.length ? encodeCursor(page.at(-1)!._id) : null,
  };
}

function encodeCursor(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function encodeIdeaRankingCursor(offset: number) {
  return encodeCursor(`gemini:${offset}`);
}

function decodeIdeaRankingCursor(value: string) {
  const decoded = decodeCursor(value);
  const match = /^gemini:(\d+)$/.exec(decoded);
  if (!match) throw new BadRequestException("Invalid cursor");
  const offset = Number(match[1]);
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new BadRequestException("Invalid cursor");
  return offset;
}

export type RecommendationCursor = { rank: number; id: string };

export function encodeRecommendationCursor(
  record: Pick<RecommendationRecord, "rank" | "_id">,
) {
  return Buffer.from(
    JSON.stringify({ rank: record.rank, id: record._id }),
    "utf8",
  ).toString("base64url");
}

export function decodeRecommendationCursor(
  value: string,
): RecommendationCursor {
  try {
    const decoded = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Partial<RecommendationCursor>;
    if (
      typeof decoded.rank !== "number" ||
      !Number.isInteger(decoded.rank) ||
      decoded.rank < 1 ||
      typeof decoded.id !== "string" ||
      !decoded.id
    )
      throw new Error("invalid");
    return { rank: decoded.rank, id: decoded.id };
  } catch {
    throw new BadRequestException("Invalid cursor");
  }
}

export function recommendationCursorFilter(cursor: RecommendationCursor) {
  return {
    $or: [
      { rank: { $gt: cursor.rank } },
      { rank: cursor.rank, _id: { $gt: cursor.id } },
    ],
  };
}

function recommendationStartIndex(
  items: RecommendationRecord[],
  cursor: RecommendationCursor,
) {
  const index = items.findIndex(
    (item) =>
      item.rank > cursor.rank ||
      (item.rank === cursor.rank && item._id > cursor.id),
  );
  return index < 0 ? items.length : index;
}

function decodeCursor(value: string) {
  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    if (!decoded || decoded.length > 200 || /[^\w:.\-/]/.test(decoded))
      throw new Error("invalid");
    return decoded;
  } catch {
    throw new BadRequestException("Invalid cursor");
  }
}

function toRankingCandidate(idea: ContentIdea): IdeaRankingCandidate {
  return {
    id: idea._id,
    title: idea.title,
    summary: idea.summary,
    languageId: idea.languageId,
    platformId: idea.platformId,
    nicheId: idea.nicheId,
  };
}

function sanitizePublicReason(reason: string) {
  return reason
    .replace(
      /^Recommended for [^:]+:\s*/i,
      "This idea fits your creative direction: ",
    )
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "this idea")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 240);
}

function stableUuid(value: string) {
  const hex = createHash("sha256").update(value).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}
