import { apiRequest } from "./api";
import type {
  ConfirmInstagramPublish,
  InstagramPublishHistory,
  InstagramPublishResponse,
} from "@creator-pulse/contracts";
export type InstagramStatus = {
  enabled: boolean;
  status: "connected" | "disconnected" | "reconnect_required";
  connection: {
    id: string;
    username: string;
    expiresAt: number | null;
    checkedAt: number;
  } | null;
  revocationPending: boolean;
};
export function instagramRequest<T>(
  token: string,
  action = "",
  method = "GET",
  body?: unknown,
) {
  return apiRequest<T>("/integrations/instagram" + action, {
    method,
    headers: { Authorization: "Bearer " + token },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export async function beginInstagramConnection(
  token: string,
  returnPath: string,
) {
  const result = await instagramRequest<{ authorizationUrl: string }>(
    token,
    "/connect",
    "POST",
    { returnPath },
  );
  const url = new URL(result.authorizationUrl);
  if (
    url.origin !== "https://www.facebook.com" ||
    url.pathname !== "/dialog/oauth"
  )
    throw Error("Unexpected Instagram authorization URL.");
  window.location.assign(url.href);
}

const publishPath = (project: string, output: string) =>
  `/video/projects/${encodeURIComponent(project)}/exports/${encodeURIComponent(output)}/instagram-publishes`;
const publishJob = (job: string) =>
  `/instagram-publishes/${encodeURIComponent(job)}`;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const instagramPublishApi = {
  history: (token: string, project: string, output: string) =>
    apiRequest<InstagramPublishHistory>(publishPath(project, output), {
      headers: auth(token),
    }),
  submit: (
    token: string,
    project: string,
    output: string,
    key: string,
    body: ConfirmInstagramPublish,
  ) =>
    apiRequest<InstagramPublishResponse>(publishPath(project, output), {
      method: "POST",
      headers: { ...auth(token), "Idempotency-Key": key },
      body: JSON.stringify(body),
    }),
  check: (token: string, job: string) =>
    apiRequest<InstagramPublishResponse>(`${publishJob(job)}/check`, {
      method: "POST",
      headers: auth(token),
    }),
};
