import type { Db } from "mongodb";
import type { VideoProject } from "@creator-pulse/contracts";
import type { GenerationAsset } from "../generation/generation.service.js";

export type TodayWork = {
  ideaId: string;
  title: string;
  stage: "script_ready" | "voice_needed" | "editing" | "exported";
  href: string;
  updatedAt: string;
};
export type TodayProgress = {
  createdWork: TodayWork[];
  excludedIdeaIds: string[];
  continueCreating: TodayWork[];
  recentlyCompleted: TodayWork[];
  savedIdeaIds: string[];
  coveredTitles: string[];
  coveredStarterNiches: string[];
};
export type ProgressFacts = {
  scripts: Pick<GenerationAsset, "ideaId" | "updatedAt">[];
  projects: Pick<
    VideoProject,
    "_id" | "script" | "narrationMediaId" | "updatedAt"
  >[];
  completed: { ideaId: string; projectId: string; updatedAt: string }[];
  titles: { _id: string; title: string; canonicalKey?: string }[];
  savedIdeaIds: string[];
};

export function buildTodayProgress(facts: ProgressFacts): TodayProgress {
  const titles = new Map(facts.titles.map((idea) => [idea._id, idea.title]));
  const work = new Map<string, TodayWork>();
  const put = (item: TodayWork) => {
    const prior = work.get(item.ideaId);
    if (!prior || item.updatedAt >= prior.updatedAt)
      work.set(item.ideaId, item);
  };
  for (const script of facts.scripts)
    put({
      ideaId: script.ideaId,
      title: titles.get(script.ideaId) ?? "Your saved script",
      stage: "script_ready",
      href: `/app/ideas/${encodeURIComponent(script.ideaId)}/script`,
      updatedAt: new Date(script.updatedAt).toISOString(),
    });
  // Existing projects take precedence over script assets, including revisions.
  for (const p of [...facts.projects].sort((a, b) =>
    a.updatedAt.localeCompare(b.updatedAt),
  )) {
    const id = p.script.ideaId;
    put({
      ideaId: id,
      title: titles.get(id) ?? "Your video",
      stage: p.narrationMediaId ? "editing" : "voice_needed",
      href: `/app/videos/${encodeURIComponent(p._id)}`,
      updatedAt: p.updatedAt,
    });
  }
  const finished = new Map<string, TodayWork>();
  for (const p of facts.completed) {
    const item: TodayWork = {
      ideaId: p.ideaId,
      title: titles.get(p.ideaId) ?? "Your completed Reel",
      stage: "exported",
      href: `/app/videos/${encodeURIComponent(p.projectId)}`,
      updatedAt: p.updatedAt,
    };
    if (
      !finished.has(p.ideaId) ||
      item.updatedAt > finished.get(p.ideaId)!.updatedAt
    )
      finished.set(p.ideaId, item);
  }
  const recent = (items: TodayWork[]) =>
    items.sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) ||
        a.ideaId.localeCompare(b.ideaId),
    );
  return {
    createdWork: recent([...finished.values(), ...work.values()]).filter(
      (item, index, all) =>
        all.findIndex((other) => other.ideaId === item.ideaId) === index,
    ),
    excludedIdeaIds: [...new Set([...work.keys(), ...finished.keys()])],
    continueCreating: recent(
      [...work.values()].filter(
        (p) =>
          !finished.has(p.ideaId) ||
          (p.updatedAt > finished.get(p.ideaId)!.updatedAt &&
            p.href !== finished.get(p.ideaId)!.href),
      ),
    ),
    recentlyCompleted: recent([...finished.values()]).slice(0, 2),
    savedIdeaIds: facts.savedIdeaIds,
    coveredStarterNiches: [
      ...new Set(
        facts.titles
          .filter(
            (t) =>
              (work.has(t._id) || finished.has(t._id)) &&
              t.canonicalKey?.startsWith("today-starter:"),
          )
          .map((t) => t.canonicalKey!.split(":")[1]!),
      ),
    ],
    coveredTitles: facts.titles
      .filter((t) => work.has(t._id) || finished.has(t._id))
      .map((t) => t.title),
  };
}

export async function mongoTodayProgress(
  db: Db,
  creatorId: string,
): Promise<TodayProgress> {
  const [scripts, projects, exports, saved] = await Promise.all([
    db
      .collection<GenerationAsset>("idea_assets")
      .aggregate<ProgressFacts["scripts"][number]>([
        { $match: { creatorId, assetType: "script" } },
        {
          $lookup: {
            from: "ai_operations",
            localField: "generationId",
            foreignField: "_id",
            as: "operation",
          },
        },
        {
          $match: {
            operation: { $elemMatch: { creatorId, status: "succeeded" } },
          },
        },
        { $project: { _id: 0, ideaId: 1, updatedAt: 1 } },
      ])
      .toArray(),
    db
      .collection<VideoProject>("video_projects")
      .find({ creatorId })
      .project<ProgressFacts["projects"][number]>({
        _id: 1,
        "script.ideaId": 1,
        narrationMediaId: 1,
        updatedAt: 1,
      })
      .toArray(),
    db
      .collection("video_exports")
      .find({ creatorId, status: "succeeded" })
      .project<{
        projectId: string;
        updatedAt: string;
        manifest: { project: { script: { ideaId: string } } };
      }>({
        _id: 0,
        projectId: 1,
        updatedAt: 1,
        "manifest.project.script.ideaId": 1,
      })
      .toArray(),
    db
      .collection("saved_ideas")
      .find({ creatorId, deletedAt: null })
      .project<{ ideaId: string }>({ _id: 0, ideaId: 1 })
      .toArray(),
  ]);
  const completed = exports.map((p) => ({
    ideaId: p.manifest.project.script.ideaId,
    projectId: p.projectId,
    updatedAt: p.updatedAt,
  }));
  const ids = [
    ...new Set([
      ...scripts.map((p) => p.ideaId),
      ...projects.map((p) => p.script.ideaId),
      ...completed.map((p) => p.ideaId),
    ]),
  ];
  const titles = ids.length
    ? await db
        .collection<{ _id: string; title: string; canonicalKey?: string }>(
          "content_ideas",
        )
        .find({
          _id: { $in: ids },
          $or: [
            { creatorId },
            { creatorId: { $exists: false } },
            { creatorId: null },
          ],
        })
        .project<{ _id: string; title: string; canonicalKey?: string }>({
          _id: 1,
          title: 1,
          canonicalKey: 1,
        })
        .toArray()
    : [];
  return buildTodayProgress({
    scripts,
    projects,
    completed,
    titles,
    savedIdeaIds: saved.map((p) => p.ideaId),
  });
}

export function alreadyCovered(title: string, coveredTitles: string[]) {
  const normalize = (s: string) =>
    s
      .normalize("NFKC")
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim();
  const value = normalize(title);
  const tokens = new Set(value.split(" "));
  return coveredTitles.some((t) => {
    const other = normalize(t);
    if (value === other) return true;
    const words = new Set(other.split(" "));
    return (
      tokens.size >= 4 &&
      words.size >= 4 &&
      [...tokens].filter((w) => words.has(w)).length /
        Math.max(tokens.size, words.size) >=
        0.92
    );
  });
}
