import type {
  SynthesisOptions,
  SynthesisTake,
  SynthesizeNarrationRequest,
  ApproveVideoScriptRequest,
  VideoScriptRevision,
  VideoProject,
  UpdateVideoProjectRequest,
  VideoWorkspace,
  VideoLibraryPage,
  VideoAllowance,
  VideoJobResponse,
  VideoExportResponse,
  VideoMediaAccess,
} from "@creator-pulse/contracts";
import { ApiError, apiRequest, requestMedia } from "./api";
const root = "/video";
const projectPath = (id: string) =>
  `${root}/projects/${encodeURIComponent(id)}`;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
async function mediaAccess(
  token: string,
  path: string,
): Promise<VideoMediaAccess> {
  try {
    const access = await apiRequest<VideoMediaAccess>(`${path}/access`, {
      headers: auth(token),
      cache: "no-store",
    });
    if (access.kind === "local") return access;
    const url = new URL(access.url);
    if (
      access.kind !== "r2" ||
      url.protocol !== "https:" ||
      !/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/u.test(url.hostname) ||
      url.port ||
      url.username ||
      url.password
    )
      throw new Error("Invalid media access link");
    return access;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404)
      return { kind: "local" };
    throw error;
  }
}
async function mediaBlob(token: string, path: string) {
  let access = await mediaAccess(token, path);
  if (access.kind === "r2") {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(access.url, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
        });
        if (response.ok) return await response.blob();
        if (![401, 403].includes(response.status)) break;
        const refreshed = await mediaAccess(token, path);
        if (refreshed.kind !== "r2") break;
        access = refreshed;
      } catch {
        break;
      }
    }
  }
  return requestMedia(`${path}/download`, token);
}
export const videoApi = {
  voiceOptions: (token: string, id: string) =>
    apiRequest<SynthesisOptions>(`${projectPath(id)}/ai-voice`, {
      headers: auth(token),
    }),
  synthesize: (token: string, id: string, body: SynthesizeNarrationRequest) =>
    apiRequest<SynthesisTake>(`${projectPath(id)}/ai-voice`, {
      method: "POST",
      headers: auth(token),
      body: JSON.stringify(body),
    }),
  approve: (token: string, body: ApproveVideoScriptRequest) =>
    apiRequest<VideoScriptRevision>(`${root}/script-revisions`, {
      method: "POST",
      headers: auth(token),
      body: JSON.stringify(body),
    }),
  create: (token: string, scriptRevisionId: string, idempotencyKey?: string) =>
    apiRequest<VideoProject>(`${root}/projects`, {
      method: "POST",
      headers: auth(token),
      body: JSON.stringify({
        schemaVersion: 1,
        scriptRevisionId,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      }),
    }),
  workspace: (token: string, id: string) =>
    apiRequest<VideoWorkspace>(`${projectPath(id)}/workspace`, {
      headers: auth(token),
    }),
  library: (token: string, cursor?: string) =>
    apiRequest<VideoLibraryPage>(
      `${root}/projects${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
      { headers: auth(token) },
    ),
  save: (token: string, id: string, body: UpdateVideoProjectRequest) =>
    apiRequest<VideoProject>(projectPath(id), {
      method: "PATCH",
      headers: auth(token),
      body: JSON.stringify(body),
    }),
  allowance: (token: string) =>
    apiRequest<VideoAllowance>(`${root}/allowance`, { headers: auth(token) }),
  upload: (
    token: string,
    id: string,
    revision: number,
    key: string,
    file: Blob,
  ) => {
    const body = new FormData();
    body.append("file", file, "voice-recording");
    return apiRequest<VideoJobResponse>(
      `${projectPath(id)}/narration-jobs?revision=${revision}`,
      {
        method: "POST",
        headers: { ...auth(token), "Idempotency-Key": key },
        body,
      },
    );
  },
  status: (token: string, id: string, job: string) =>
    apiRequest<VideoJobResponse>(
      `${projectPath(id)}/jobs/${encodeURIComponent(job)}`,
      { headers: auth(token) },
    ),
  cancel: (token: string, id: string, job: string) =>
    apiRequest<VideoJobResponse>(
      `${projectPath(id)}/jobs/${encodeURIComponent(job)}/cancel`,
      { method: "POST", headers: auth(token) },
    ),
  prepare: (token: string, id: string, revision: number, key: string) =>
    apiRequest<VideoExportResponse>(`${projectPath(id)}/exports`, {
      method: "POST",
      headers: auth(token),
      body: JSON.stringify({
        schemaVersion: 1,
        expectedRevision: revision,
        idempotencyKey: key,
      }),
    }),
  start: (token: string, id: string, output: string) =>
    apiRequest<VideoJobResponse>(
      `${projectPath(id)}/exports/${encodeURIComponent(output)}/start`,
      { method: "POST", headers: auth(token) },
    ),
  preview: (
    token: string,
    id: string,
    revision: number,
    time: number,
    signal?: AbortSignal,
    foreground = false,
  ) =>
    requestMedia(
      `${projectPath(id)}/preview?revision=${revision}&time=${time}${foreground ? "&layer=foreground" : ""}`,
      token,
      signal,
    ),
  audio: (token: string, id: string, media: string) =>
    mediaBlob(token, `${projectPath(id)}/media/${encodeURIComponent(media)}`),
  exportAccess: (token: string, id: string, output: string) =>
    mediaAccess(
      token,
      `${projectPath(id)}/exports/${encodeURIComponent(output)}`,
    ),
  download: (token: string, id: string, output: string) =>
    mediaBlob(
      token,
      `${projectPath(id)}/exports/${encodeURIComponent(output)}`,
    ),
};
