import type { VideoMedia } from "@creator-pulse/contracts";
import { r2Config } from "./r2-storage.js";

/** Validate storage configuration without returning credentials to callers. */
export function videoStorageConfig(
  environment: NodeJS.ProcessEnv = process.env,
) {
  const provider = environment.VIDEO_STORAGE_PROVIDER?.trim() || "local";
  if (provider === "local") return { provider } as const;
  if (provider !== "r2") throw new Error("Invalid VIDEO_STORAGE_PROVIDER");
  r2Config(environment);
  return { provider: "r2" } as const;
}

/** Legacy media without a location was written to the local volume. */
export function localVideoStorageKey(
  media: Pick<VideoMedia, "storageKey" | "storageLocation">,
) {
  if (media.storageLocation && media.storageLocation.backend !== "local")
    throw new Error("This media requires an unavailable storage backend");
  return media.storageKey;
}
