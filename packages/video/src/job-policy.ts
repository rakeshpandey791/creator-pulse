import { DEFAULT_VIDEO_POLICY, type VideoPolicy } from "./jobs.js";
export function videoPolicyFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): VideoPolicy {
  const policy = { ...DEFAULT_VIDEO_POLICY };
  for (const [key, variable] of Object.entries({
    monthlyLimit: "VIDEO_MONTHLY_EXPORT_LIMIT",
    globalMonthlyLimit: "VIDEO_GLOBAL_MONTHLY_LIMIT",
    maxPending: "VIDEO_MAX_PENDING",
    maxStoredBytes: "VIDEO_MAX_STORED_BYTES",
    minFreeBytes: "VIDEO_MIN_FREE_BYTES",
    workBudgetBytes: "VIDEO_WORK_BUDGET_BYTES",
  }))
    if (env[variable]) Object.assign(policy, { [key]: Number(env[variable]) });
  if (env.VIDEO_MODEL_REVISION) policy.modelRevision = env.VIDEO_MODEL_REVISION;
  if (env.VIDEO_RENDERER_REVISION)
    policy.rendererRevision = env.VIDEO_RENDERER_REVISION;
  if (env.VIDEO_PILOT_CREATOR_IDS !== undefined)
    policy.allowedCreatorIds = [
      ...new Set(
        env.VIDEO_PILOT_CREATOR_IDS.split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ];
  if (env.NODE_ENV === "production" && env.VIDEO_JOBS_ENABLED === "true") {
    if (!policy.allowedCreatorIds?.length)
      throw new Error(
        "Production video pilot requires explicit creator invitations",
      );
    if (policy.monthlyLimit > 3 || policy.globalMonthlyLimit > 100)
      throw new Error(
        "Production video pilot capacity exceeds the reviewed pilot bounds",
      );
  }
  return policy;
}
