"use client";
import { useEffect, useRef, useState } from "react";
import { isInstagramReturnPath } from "@creator-pulse/contracts";
import { getAccessToken } from "../../../lib/api";
import { instagramRequest } from "../../../lib/instagram-api";

export default function InstagramCallback() {
  const started = useRef(false);
  const [message, setMessage] = useState("Completing Instagram connection…");
  const [returnPath, setReturnPath] = useState("/app/settings/profile");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const query = new URLSearchParams(window.location.search);
    const state = query.get("state");
    const code = query.get("code");
    const error = query.get("error");
    window.history.replaceState(null, "", "/instagram/callback");
    const token = getAccessToken();
    if (!token || !state) {
      setMessage("Sign in and start a new Instagram connection from Settings.");
      return;
    }
    void instagramRequest<{ returnPath: string; cancelled: boolean }>(
      token,
      "/complete",
      "POST",
      { state, code, error },
    )
      .then((result) => {
        if (!isInstagramReturnPath(result.returnPath))
          throw Error("Unexpected return page.");
        if (result.cancelled) {
          setReturnPath(result.returnPath);
          setMessage("Instagram connection was cancelled.");
        } else window.location.replace(result.returnPath);
      })
      .catch((cause) =>
        setMessage(
          cause instanceof Error
            ? cause.message
            : "Instagram connection could not complete. Start again in Settings.",
        ),
      );
  }, []);
  return (
    <main className="auth-page">
      <h1>Instagram connection</h1>
      <p role="status">{message}</p>
      <a href={returnPath}>
        {returnPath.startsWith("/app/videos/")
          ? "Return to your video"
          : "Return to Settings"}
      </a>
    </main>
  );
}
