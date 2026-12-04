"use client";
import { useCallback, useEffect, useState } from "react";
import { getAccessToken } from "../lib/api";
import {
  beginInstagramConnection,
  instagramRequest,
  type InstagramStatus,
} from "../lib/instagram-api";

export function InstagramConnection() {
  const [status, setStatus] = useState<InstagramStatus>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loadStatus = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setError("Sign in to manage Instagram.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setStatus(await instagramRequest<InstagramStatus>(token));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Instagram connection status is unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);
  async function act(action: "connect" | "refresh" | "disconnect") {
    const token = getAccessToken();
    if (!token) {
      setError("Sign in to manage Instagram.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (action === "connect") {
        await beginInstagramConnection(token, "/app/settings/profile");
      } else {
        const result = await instagramRequest<InstagramStatus>(
          token,
          action === "refresh" ? "/refresh" : "",
          action === "refresh" ? "POST" : "DELETE",
        );
        setStatus(result);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Instagram request failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="settings-panel panel"
      aria-labelledby="instagram-heading"
    >
      <h2 id="instagram-heading">Instagram</h2>
      {!status && !error && <p role="status">Checking Instagram connection…</p>}
      {status?.status === "connected" && (
        <p role="status">Connected to Instagram</p>
      )}
      {!status && error && (
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => void loadStatus()}
        >
          Retry connection check
        </button>
      )}
      {busy && status && <p role="status">Updating Instagram connection…</p>}
      {status && (
        <>
          <p>
            {status.connection
              ? "@" + status.connection.username
              : "Connect your Instagram professional account."}
          </p>
          {status.status === "reconnect_required" && (
            <p>
              Instagram access needs to be renewed. Connect again to continue.
            </p>
          )}
          {!status.enabled && (
            <p>Instagram connection is being prepared for this account.</p>
          )}
          {status.enabled && (
            <button
              type="button"
              className="button button-primary"
              disabled={busy || status.revocationPending}
              onClick={() => void act("connect")}
            >
              {status.connection ? "Reconnect Instagram" : "Connect Instagram"}
            </button>
          )}
          {status.connection && status.enabled && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void act("refresh")}
            >
              Check connection
            </button>
          )}
          {(status.connection || status.revocationPending) && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void act("disconnect")}
            >
              {status.revocationPending
                ? "Finish disconnecting"
                : "Disconnect Instagram"}
            </button>
          )}
          {status.revocationPending && (
            <p>
              Instagram access is disabled locally. Finish disconnecting to
              confirm removal with Meta.
            </p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
