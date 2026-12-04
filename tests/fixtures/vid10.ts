import { createHash } from "node:crypto";
import { storyboardTimeline } from "@creator-pulse/contracts";
import { renderFixture } from "./vid03.js";
export function motionFixture(seconds = 30) {
  const f = renderFixture(seconds);
  const words = [
    ["Put the phone away.", "phone"],
    ["Write in a notebook.", "notebook"],
    ["Prepare the ingredients.", "ingredients"],
    ["Review your savings.", "savings"],
    ["First prepare, then work.", "sequence"],
    ["Try one small idea today.", "none"],
  ] as const;
  let offset = 0;
  const content = words.map((w) => w[0]).join(" ");
  f.manifest.project.script.content = content;
  f.manifest.project.script.sourceHash = createHash("sha256")
    .update(content)
    .digest("hex");
  f.manifest.project.storyboard = {
    version: "storyboard-v2",
    cacheKey: "0".repeat(64),
    sourceHash: f.manifest.project.script.sourceHash,
    mode: "fallback",
    provider: "none",
    timing: "provisional",
    narrationHash: null,
    phraseRefs: [],
    beats: words.map(([title, assetKey], i) => {
      const start = offset;
      offset += title.length + (i < words.length - 1 ? 1 : 0);
      return {
        sourceStart: start,
        sourceEnd: offset,
        title,
        labels: [],
        template: "opening",
        assetKey,
      };
    }),
  };
  f.manifest.project.templateVersion = "saffron-v2";
  const captions = words.map(([text], i) => ({
    id: `p-${i}`,
    text,
    start: (i * seconds) / 6,
    end: ((i + 1) * seconds) / 6,
  }));
  f.manifest.project.scenes = storyboardTimeline(
    f.manifest.project.storyboard,
    content,
    seconds,
    captions,
  ).scenes;
  f.manifest.project.captions = captions;
  return f;
}
