"use client";
import { useEffect, useState } from "react";
import { DiscoveryShell } from "../../../../components/discovery-ui";
import { VideoWorkspace } from "../../../../components/video/video-workspace";
export default function VideoPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const [id, setId] = useState("");
  const [instagramExport, setInstagramExport] = useState<string | null>(null);
  useEffect(() => {
    void params.then((value) => {
      setInstagramExport(
        new URLSearchParams(window.location.search).get("instagramExport"),
      );
      setId(value.projectId);
    });
  }, [params]);
  return (
    <DiscoveryShell active="library">
      {id ? (
        <VideoWorkspace
          key={`${id}:${instagramExport ?? ""}`}
          projectId={id}
          instagramExport={instagramExport}
        />
      ) : (
        <p role="status">Loading your video…</p>
      )}
    </DiscoveryShell>
  );
}
