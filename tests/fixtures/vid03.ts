import { createHash, randomUUID } from "node:crypto";
import type {
  VideoExport,
  VideoProject,
  VideoMedia,
  VideoTemplate,
} from "@creator-pulse/contracts";

export function renderFixture(seconds = 30) {
  const bytes = Buffer.alloc(44 + seconds * 32000);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24);
  bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  // Audible synthetic fixture, not creator speech or a transcription-quality claim.
  for (let i = 0; i < seconds * 16000; i++)
    bytes.writeInt16LE(
      Math.round(Math.sin((i * 2 * Math.PI * 440) / 16000) * 1200),
      44 + i * 2,
    );
  const owner = randomUUID();
  const projectId = randomUUID();
  const scriptId = randomUUID();
  const mediaId = randomUUID();
  const now = new Date().toISOString();
  const duration = seconds / 5;
  const content = [
    ["opening", "फोन से छोटा ब्रेक लें", ["एक समय में एक काम"]],
    [
      "steps",
      "अपनी पढ़ाई की तैयारी करने से पहले एक छोटा सा काम चुनें और उसे साफ़ शब्दों में लिखें",
      ["पहला काम चुनें", "फोन थोड़ा दूर रखें", "पढ़ाई के लिए जगह बनाएँ"],
    ],
    [
      "comparison",
      "अपनी दोनों सूचियाँ देखें",
      ["पहली सूची", "दूसरी सूची", "आज का काम", "कल का काम"],
    ],
    ["timeline", "अपना क्रम तय करें", ["तैयारी", "एक काम", "छोटा ब्रेक"]],
    ["closing", "अपने शब्दों में समझाएँ", ["लिखें और दोबारा देखें"]],
  ] as const;
  const captions = [
    "अपनी पढ़ाई शुरू करने से पहले आज का सबसे ज़रूरी काम लिख लें।",
    "फोन थोड़ा दूर रखें, ताकि आपका ध्यान बार-बार न भटके।",
    "दोनों सूचियों में से आज का एक काम चुनें।",
    "पहले तैयारी करें, फिर काम करें और छोटा ब्रेक लें।",
    "अपने अनुभव को अपने शब्दों में लिखें और दोबारा देखें।",
  ];
  const project: VideoProject = {
    _id: projectId,
    schemaVersion: 1,
    creatorId: owner,
    scriptRevisionId: scriptId,
    script: {
      _id: scriptId,
      schemaVersion: 1,
      creatorId: owner,
      ideaId: randomUUID(),
      generationId: randomUUID(),
      assetId: randomUUID(),
      sourceHash: "0".repeat(64),
      content: captions.join(" "),
      language: "hi",
      durationSeconds: seconds,
      approvedAt: now,
    },
    revision: 1,
    templateVersion: "saffron-v1",
    scenes: content.map(([template, title, labels], i) => ({
      id: `scene-${i}`,
      template: template as VideoTemplate,
      title,
      labels: [...labels],
      start: i * duration,
      end: (i + 1) * duration,
    })),
    captions: captions.map((text, i) => ({
      id: `caption-${i}`,
      text,
      start: i * duration,
      end: (i + 1) * duration,
    })),
    narrationMediaId: mediaId,
    createdAt: now,
    updatedAt: now,
  };
  const narration: VideoMedia = {
    _id: mediaId,
    schemaVersion: 1,
    creatorId: owner,
    projectId,
    kind: "narration",
    storageKey: `${randomUUID()}.bin`,
    mimeType: "audio/wav",
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    durationSeconds: seconds,
    createdAt: now,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const manifest: VideoExport["manifest"] = {
    project,
    narration,
    width: 720,
    height: 1280,
    fps: 30,
  };
  return { manifest, bytes };
}
