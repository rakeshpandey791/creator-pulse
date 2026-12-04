import {
  storyboardVisual,
  type StoryboardAsset,
  type VideoProject,
  type VideoScene,
  type VideoTemplate,
} from "@creator-pulse/contracts";
// Browser-safe shared motion composition: constants/allowlisted geometry only, no user SVG or URLs.
const C = {
  canvas: "#F7F5F0",
  ink: "#20201E",
  accent: "#C97822",
  border: "#E5E1D8",
  tint: "#FCEDDC",
};
export const MOTION_VERSION = "saffron-v2" as const;
export function sceneAsset(
  project: VideoProject,
  scene: VideoScene,
): StoryboardAsset {
  const board = project.storyboard;
  if (!board || board.version !== "storyboard-v2") return "none";
  const matches = board.beats.filter(
    (b) =>
      b.title === scene.title &&
      b.sourceStart >= 0 &&
      b.sourceEnd > b.sourceStart &&
      b.sourceEnd <= project.script.content.length,
  );
  if (matches.length !== 1) return "none";
  const beat = matches[0]!;
  return storyboardVisual(
    project.script.content.slice(beat.sourceStart, beat.sourceEnd),
    beat.assetKey,
    scene.template,
    scene.labels,
  ).assetKey;
}
export function visualScene(
  project: VideoProject,
  scene: VideoScene,
): VideoScene {
  const beat = project.storyboard?.beats.find((b) => b.title === scene.title);
  if (!beat)
    return scene.template === "comparison" && scene.labels.length < 2
      ? { ...scene, template: "opening" }
      : scene;
  const visual = storyboardVisual(
    project.script.content.slice(beat.sourceStart, beat.sourceEnd),
    beat.assetKey,
    scene.template,
    scene.labels,
  );
  return { ...scene, template: visual.template, labels: visual.labels };
}
function monkey(x: number, y: number, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><circle cx="-102" cy="0" r="36" fill="${C.tint}" stroke="${C.ink}" stroke-width="4"/><circle cx="102" cy="0" r="36" fill="${C.tint}" stroke="${C.ink}" stroke-width="4"/><path d="M-90 65Q-130-30-65-92Q0-145 65-92Q130-30 90 65Q0 125-90 65Z" fill="${C.tint}" stroke="${C.ink}" stroke-width="4"/><path d="M0-50Q-65-100-72-20Q-100 80 0 88Q100 80 72-20Q65-100 0-50Z" fill="white"/><ellipse cx="-36" cy="-10" rx="8" ry="12" fill="${C.ink}"/><ellipse cx="36" cy="-10" rx="8" ry="12" fill="${C.ink}"/><path d="M-10 28q10 8 20 0M-27 52q27 18 54 0" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/></g>`;
}
const ease = (n: number) => 1 - (1 - Math.max(0, Math.min(1, n))) ** 3;
const check = `<path d="m-16 0 11 12 23-27" fill="none" stroke="${C.accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
function notebook(p: number) {
  return `<rect x="220" y="365" width="280" height="360" rx="22" fill="white" stroke="${C.border}" stroke-width="3"/><path d="M270 365v360" stroke="${C.border}" stroke-width="2"/>${[415, 475, 535, 595, 655].map((y) => `<path d="M292 ${y}h170" stroke="${C.border}" stroke-width="4" stroke-linecap="round"/>`).join("")}<g opacity="${p}"><rect x="283" y="445" width="190" height="60" rx="12" fill="${C.tint}"/><g transform="translate(318 475)">${check}</g><path d="M350 475h95" stroke="${C.accent}" stroke-width="5" stroke-linecap="round"/></g>${[405, 465, 525, 585, 645, 705].map((y) => `<path d="M205 ${y}h30" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>`).join("")}`;
}
/** Seconds, not fraction-of-scene, so short and long scenes use the same restrained entrance. */
export function motionOverlaySvg(
  asset: StoryboardAsset,
  template: VideoTemplate,
  labelCount: number,
  elapsed: number,
  reducedMotion = false,
): string {
  if (
    ![
      "none",
      "phone",
      "notebook",
      "ingredients",
      "savings",
      "sequence",
      "monkey",
    ].includes(asset) ||
    !["opening", "steps", "comparison", "timeline", "closing"].includes(
      template,
    ) ||
    !Number.isInteger(labelCount) ||
    labelCount < 0 ||
    labelCount > 6 ||
    !Number.isFinite(elapsed) ||
    elapsed < 0
  )
    throw Error("Invalid motion composition");
  if (template === "comparison" && labelCount < 2) template = "opening";
  const enter = reducedMotion ? 1 : ease(elapsed / 0.55),
    p = (delay: number) => (reducedMotion ? 1 : ease((elapsed - delay) / 0.55));
  let art = "";
  // A diagram with labels keeps fixed anchor positions; text never floats away from its object.
  if (template === "comparison")
    art = `<rect x="62" y="310" width="276" height="565" rx="22" fill="white" stroke="${C.border}" stroke-width="3"/><rect x="382" y="310" width="276" height="565" rx="22" fill="white" stroke="${C.accent}" stroke-width="3" opacity="${enter}"/>`;
  else if (
    (template === "steps" || template === "timeline") &&
    labelCount > 0
  ) {
    art =
      `<path d="M98 355v${(labelCount - 1) * 84}" stroke="${C.border}" stroke-width="4"/>` +
      Array.from(
        { length: labelCount },
        (_, i) =>
          `<g opacity="${p(i * 0.18)}"><circle cx="98" cy="${355 + i * 84}" r="14" fill="${C.accent}"/></g>`,
      ).join("");
  } else if (asset === "monkey") art = monkey(360, 510, 1.2);
  else if (asset === "phone") {
    const travel = labelCount ? 0 : 50 * p(0.7);
    art = `<g transform="translate(${-travel} 0)"><rect x="290" y="370" width="160" height="280" rx="26" fill="white" stroke="${C.ink}" stroke-width="5"/><rect x="304" y="395" width="132" height="215" rx="12" fill="#F0ECE4"/><path d="M345 382h50" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/><path d="m340 475 60 60m0-60-60 60" stroke="${C.accent}" stroke-width="7" stroke-linecap="round"/></g><g opacity="${p(1)}"><path d="M220 485h-65m15-14-15 14 15 14" stroke="${C.accent}" stroke-width="4" fill="none"/></g>`;
  } else if (asset === "notebook") art = notebook(p(0.8));
  else if (asset === "ingredients")
    art = Array.from(
      { length: 3 },
      (_, i) =>
        `<g opacity="${p(i * 0.18)}"><rect x="${110 + i * 175}" y="420" width="145" height="200" rx="20" fill="white" stroke="${C.border}" stroke-width="3"/><path d="M${118 + i * 175} 415h129" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/><ellipse cx="${183 + i * 175}" cy="535" rx="34" ry="28" fill="${C.tint}" stroke="${C.accent}" stroke-width="3"/><path d="M${183 + i * 175} 510q-5-22 15-30" stroke="${C.accent}" stroke-width="3" fill="none"/></g>`,
    ).join("");
  else if (asset === "savings")
    art = `<rect x="205" y="450" width="310" height="190" rx="26" fill="white" stroke="${C.ink}" stroke-width="4"/><path d="M220 450v-22a18 18 0 0 1 18-18h235" fill="none" stroke="${C.border}" stroke-width="5"/><rect x="420" y="505" width="110" height="72" rx="14" fill="${C.tint}" stroke="${C.accent}" stroke-width="3"/><circle cx="453" cy="541" r="8" fill="${C.accent}"/><g opacity="${p(0.5)}" transform="translate(0 ${-35 * (1 - p(0.5))})"><circle cx="350" cy="390" r="38" fill="${C.tint}" stroke="${C.accent}" stroke-width="4"/><circle cx="350" cy="390" r="25" fill="none" stroke="${C.accent}" stroke-width="2"/></g>`;
  else if (asset === "sequence")
    art =
      `<path d="M170 530h380" stroke="${C.border}" stroke-width="4"/>` +
      [0, 1, 2]
        .map(
          (i) =>
            `<g opacity="${p(i * 0.4)}"><rect x="${90 + i * 200}" y="465" width="140" height="140" rx="22" fill="white" stroke="${i === 1 ? C.accent : C.border}" stroke-width="3"/><circle cx="${160 + i * 200}" cy="535" r="18" fill="${C.tint}" stroke="${C.accent}" stroke-width="3"/></g>`,
        )
        .join("");
  if (template === "comparison" && asset === "monkey")
    art += `<g opacity="${p(0.25)}">${monkey(200, 650, 0.8)}</g><g opacity="${p(0.5)}">${monkey(520, 650, 0.8)}</g>`;
  // 'none' is a genuine typography fallback, not another unrelated document/check icon.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect x="0" y="282" width="720" height="635" fill="${C.canvas}"/><g opacity="${enter}" transform="${labelCount > 0 && !["steps", "timeline", "comparison"].includes(template) ? "translate(126 105) scale(.65)" : "translate(0 0)"}">${art}</g></svg>`;
}
export function motionFrameSvg(...args: Parameters<typeof motionOverlaySvg>) {
  return motionOverlaySvg(...args).replace(
    '<rect x="0" y="282" width="720" height="635"',
    '<rect x="0" y="0" width="720" height="1280"',
  );
}
