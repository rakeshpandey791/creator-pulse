import { createHash } from "node:crypto";
import {
  parseSemanticStoryboard,
  storyboardTimeline,
  type StoryboardAsset,
} from "@creator-pulse/contracts";
import { renderFixture } from "./vid03.js";
export const VID12_CASES = [
  {
    source: "creator",
    seconds: 30,
    topic: "fitness",
    language: "hi",
    lines: [
      "फोन दूर रखें।",
      "पहले थोड़ा आराम करें।",
      "फिर पानी पीकर अपना अगला काम चुनें।",
    ],
    assets: ["phone", "sequence", "sequence"],
  },
  {
    source: "creator",
    seconds: 45,
    topic: "food",
    language: "hi",
    lines: [
      "खाना बनाने की सामग्री तैयार रखें।",
      "पहले सब्जियां धो लें।",
      "फिर अपनी कॉपी में भोजन की योजना लिखें।",
    ],
    assets: ["ingredients", "ingredients", "notebook"],
  },
  {
    source: "creator",
    seconds: 60,
    topic: "education",
    language: "hinglish",
    lines: [
      "Phone ko door rakho.",
      "Notebook mein ek kaam write karo.",
      "First prepare, then work.",
    ],
    assets: ["phone", "notebook", "sequence"],
  },
  {
    source: "ai_fixture",
    seconds: 30,
    topic: "finance",
    language: "hi",
    lines: [
      "अपनी बचत और खर्च लिखें।",
      "कॉपी में बजट बनाएं।",
      "पहले खर्च देखें फिर बचत का काम चुनें।",
    ],
    assets: ["savings", "notebook", "savings"],
  },
  {
    source: "ai_fixture",
    seconds: 45,
    topic: "education",
    language: "hi",
    lines: [
      "पढ़ने से पहले फोन दूर रखें।",
      "कॉपी में एक काम लिखें।",
      "फिर अगले काम की तैयारी करें।",
    ],
    assets: ["phone", "notebook", "sequence"],
  },
  {
    source: "ai_fixture",
    seconds: 60,
    topic: "food",
    language: "hinglish",
    lines: [
      "Meal ke ingredients ready rakho.",
      "Notebook mein meal plan write karo.",
      "First prepare, then cook the food.",
    ],
    assets: ["ingredients", "notebook", "ingredients"],
  },
] as const;
export function integratedVideoFixture(input: (typeof VID12_CASES)[number]) {
  const f = renderFixture(input.seconds),
    p = f.manifest.project;
  const content = input.lines.join(" ");
  p.script.content = content;
  p.script.language = input.language;
  p.script.sourceHash = createHash("sha256").update(content).digest("hex");
  const beats = parseSemanticStoryboard(
    {
      scenes: input.lines.map((_, i) => ({
        from: i,
        to: i + 1,
        assetKey: input.assets[i] as StoryboardAsset,
      })),
    },
    content,
  );
  p.storyboard = {
    version: "storyboard-v2",
    cacheKey: "0".repeat(64),
    sourceHash: p.script.sourceHash,
    mode: "fallback",
    provider: "none",
    timing: "custom",
    narrationHash: f.manifest.narration.sha256,
    phraseRefs: [],
    beats,
  };
  p.templateVersion = "saffron-v2";
  p.captions = input.lines.map((text, i) => ({
    id: `caption-${i}`,
    text,
    start: (i * input.seconds) / 3,
    end: ((i + 1) * input.seconds) / 3,
  }));
  p.scenes = storyboardTimeline(
    p.storyboard,
    content,
    input.seconds,
    [],
  ).scenes;
  if (input.source === "ai_fixture")
    f.manifest.narration.synthesis = {
      source: "elevenlabs",
      voiceId: "fixture-only-no-provider-call",
      modelId: "fixture",
      speed: 1,
      scriptRevisionId: p.scriptRevisionId,
      sourceHash: p.script.sourceHash,
      synthesisHash: "0".repeat(64),
      timing: "manual",
      license: "noncommercial_test",
    };
  return f;
}
