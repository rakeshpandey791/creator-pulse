import { SEARCH_DEMO, searchIllustration } from "./editorial-search.js";
import {
  binarySearchIllustration,
  binarySearchTitle,
  isBinarySearchFrame,
} from "./binary-search-motion.js";
import { semanticIllustration } from "./editorial-subjects.js";
import { cookingFrame, hasCookingActions } from "./cooking-actions.js";
import { cookingIllustration } from "./cooking-motion.js";
import { inboxScene, inboxIllustration } from "./editorial-inbox.js";
import { plannedIllustration, plannedProgress } from "./planned-motion.js";
import type { TextSlot } from "./templates.js";
import {
  editorialVisual,
  EDITORIAL_VIDEO_STYLE,
  type VideoTemplateVersion,
  type VideoProject,
  type VideoScene,
  type VideoCaption,
} from "@creator-pulse/contracts";
import {
  storyFrame,
  storyIllustration,
  storySubject,
  storyText,
  storyTextSlots,
} from "./story-motion.js";
const C = {
  paper: "#F7F5F0",
  ink: "#20201E",
  orange: "#C97822",
  tint: "#FCE8D0",
  border: "#E5E1D8",
  teal: "#285B61",
  mint: "#DDEBE5",
  white: "#FFFFFF",
};
const ease = (v: number) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3;
function beatFor(project: VideoProject, scene: VideoScene) {
  const n = /^story-(\d+)$/u.exec(scene.id);
  if (n) return project.storyboard?.beats[Number(n[1]) - 1];
  const matches =
    project.storyboard?.beats.filter((b) => b.title === scene.title) ?? [];
  return matches.length === 1 ? matches[0] : undefined;
}
/** A caption crossing several beats keeps the planned visual order. Cut points
 * inside that merged scene are estimated from the approved source spans. */
export function timedEditorialScene(
  project: VideoProject,
  scene: VideoScene,
  time: number,
): VideoScene {
  const board = project.storyboard;
  const start = /^story-(\d+)$/u.exec(scene.id);
  if (
    project.templateVersion !== EDITORIAL_VIDEO_STYLE ||
    board?.timing !== "phrase_aligned" ||
    !start
  )
    return scene;
  const first = Number(start[1]) - 1;
  const next = project.scenes.find(
    (candidate) => candidate.start === scene.end,
  );
  const end = next ? /^story-(\d+)$/u.exec(next.id) : undefined;
  const limit = end
    ? Number(end[1]) - 1
    : next
      ? first + 1
      : board.beats.length;
  const beats = board.beats.slice(first, limit);
  if (beats.length < 2 || !beats.some((beat) => beat.visual)) return scene;

  const firstOffset = beats[0]!.sourceStart;
  const total = beats.at(-1)!.sourceEnd - firstOffset;
  const scale = (scene.end - scene.start) / total;
  const boundary = (offset: number) =>
    scene.start + (offset - firstOffset) * scale;
  const index = beats.findIndex(
    (beat, i) => i === beats.length - 1 || time < boundary(beat.sourceEnd),
  );
  const beat = beats[index]!;
  return {
    ...scene,
    id: `story-${first + index + 1}`,
    start: index ? boundary(beats[index - 1]!.sourceEnd) : scene.start,
    end: index === beats.length - 1 ? scene.end : boundary(beat.sourceEnd),
    ...(index
      ? { title: beat.title, labels: beat.labels, template: beat.template }
      : {}),
  };
}
function visualPlan(project: VideoProject, scene: VideoScene) {
  if (project.templateVersion !== EDITORIAL_VIDEO_STYLE) return undefined;
  const beat = beatFor(project, scene);
  if (!beat?.visual || scene.template !== beat.template) return undefined;
  const labels = JSON.stringify(scene.labels);
  return labels === JSON.stringify(beat.labels) ||
    labels === JSON.stringify(beat.visual.nodes.map(({ quote }) => quote))
    ? beat.visual
    : undefined;
}
function sceneSource(
  project: VideoProject,
  scene: VideoScene,
  fallback: string,
) {
  const beat = beatFor(project, scene);
  if (!beat) return fallback;
  const next = project.scenes.find((item) => item.start === scene.end);
  const end =
    !beat.visual && project.storyboard?.timing === "phrase_aligned"
      ? next
        ? (beatFor(project, next)?.sourceStart ?? beat.sourceEnd)
        : project.scenes.at(-1)?.id === scene.id
          ? project.script.content.length
          : beat.sourceEnd
      : beat.sourceEnd;
  return project.script.content.slice(
    beat.sourceStart,
    Math.max(beat.sourceEnd, end),
  );
}
function specializedAsset(project: VideoProject, source: string) {
  if (project.templateVersion !== EDITORIAL_VIDEO_STYLE) return undefined;
  const content = project.script.content;
  return (
    storySubject(source, content) ??
    (hasCookingActions(source, content) ? "cooking-action" : undefined)
  );
}
export function editorialScene(
  project: VideoProject,
  scene: VideoScene,
): VideoScene {
  const beat = beatFor(project, scene);
  const source = sceneSource(project, scene, scene.title);
  const visual = editorialVisual(
    source,
    project.script.content,
    beat?.assetKey ?? "none",
    beat && JSON.stringify(scene.labels) === JSON.stringify(beat.labels)
      ? []
      : scene.labels,
  );
  const sentence =
    source.trim().match(/^[^.!?।\n]+[.!?।]?/u)?.[0] ?? source.trim();
  const customLabels = beat
    ? scene.labels.length > 0 &&
      JSON.stringify(scene.labels) !== JSON.stringify(beat.labels)
    : scene.labels.length > 0;
  if (
    project.templateVersion === EDITORIAL_VIDEO_STYLE &&
    isBinarySearchFrame(project, scene, source)
  )
    return {
      ...scene,
      title:
        beat && scene.title === beat.title
          ? binarySearchTitle(project)
          : scene.title,
      labels: customLabels ? scene.labels : [],
    };
  const title =
    beat && scene.title === beat.title
      ? sentence.length <= 70
        ? sentence
        : visual.labels.slice(0, 3).join(" · ") || scene.title
      : scene.title;
  const display = { ...scene, title, labels: visual.labels };
  const planned = visualPlan(project, scene);
  const specialized = specializedAsset(project, source);
  if (planned && !specialized)
    return { ...display, labels: planned.nodes.map(({ quote }) => quote) };
  return project.templateVersion === EDITORIAL_VIDEO_STYLE
    ? storyText(
        display,
        source,
        specialized ?? visual.assetKey,
        customLabels,
        Boolean(beat && scene.template !== beat.template),
      )
    : display;
}
export function editorialAsset(project: VideoProject, scene: VideoScene) {
  const beat = beatFor(project, scene);
  const source = sceneSource(project, scene, scene.title);
  if (
    project.templateVersion === EDITORIAL_VIDEO_STYLE &&
    isBinarySearchFrame(project, scene, source)
  )
    return "binary-search";
  const planned = visualPlan(project, scene);
  return (
    specializedAsset(project, source) ??
    (planned ? `planned-${planned.layout}` : undefined) ??
    editorialVisual(source, project.script.content, beat?.assetKey ?? "none")
      .assetKey
  );
}
function mail(x: number, y: number, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="156" height="98" rx="14" fill="${C.white}" stroke="${C.teal}" stroke-width="4"/><path d="m7 12 71 51 71-51" fill="none" stroke="${C.teal}" stroke-width="4"/><path d="m8 88 42-35m98 35-42-35" stroke="${C.border}" stroke-width="3"/></g>`;
}
function check(x: number, y: number) {
  return `<path d="m${x} ${y} 12 13 24-28" stroke="${C.orange}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function calendar(x: number, y: number, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><rect width="186" height="172" rx="18" fill="${C.white}" stroke="${C.teal}" stroke-width="4"/><path d="M0 45h186M45-12v32m96-32v32" stroke="${C.teal}" stroke-width="7" stroke-linecap="round"/>${[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${25 + c * 37}" y="${66 + r * 32}" width="16" height="13" rx="4" fill="${r === 1 && c === 1 ? C.orange : C.mint}"/>`)).join("")}</g>`;
}
function inboxAction(i: number, x: number, y: number, active: boolean) {
  const color = active ? C.white : C.teal;
  if (i === 0)
    return `<path d="m${x + 15} ${y + 1}-10 8 10 8m-9-8h12q8 0 8 10" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (i === 1)
    return `<path d="M${x + 3} ${y + 4}h22v5h-22Zm2 5v14h18v-14m-12 6h6" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>`;
  return `<path d="M${x + 3} ${y + 5}h22v18h-22Zm0 5h22m-16-9v7m10-7v7" fill="none" stroke="${color}" stroke-width="2.1"/><circle cx="${x + 11}" cy="${y + 16}" r="2" fill="${color}"/>`;
}
function subject(asset: string, t: number, reduced: boolean, active: number) {
  const p = (delay = 0) => (reduced ? 1 : ease((t - delay) / 0.7)),
    flow = reduced ? 1 : (t % 3.6) / 3.6;
  if (asset === "inbox")
    return `<rect x="90" y="304" width="540" height="338" rx="28" fill="${C.white}" stroke="${C.border}" stroke-width="3"/><path d="M91 363h538" stroke="${C.border}" stroke-width="3"/><circle cx="118" cy="333" r="6" fill="${C.orange}"/><circle cx="140" cy="333" r="6" fill="${C.mint}"/><path d="M177 333h170" stroke="${C.teal}" stroke-width="7" stroke-linecap="round"/>${[0, 1, 2].map((i) => `<g opacity="${p(i * 0.2)}" transform="translate(${(1 - p(i * 0.2)) * 45} 0)"><rect x="116" y="${390 + i * 69}" width="488" height="54" rx="12" fill="${i === active ? C.tint : "#F6F7F5"}"/><rect x="133" y="${404 + i * 69}" width="28" height="24" rx="5" fill="${i === active ? C.orange : C.mint}"/>${inboxAction(i, 133, 402 + i * 69, i === active)}<path d="M180 ${411 + i * 69}h${195 - i * 32}m-${195 - i * 32} 13h${280 - i * 25}" stroke="${i === active ? C.teal : C.border}" stroke-width="5" stroke-linecap="round"/></g>`).join("")}<g opacity="${Math.sin(flow * Math.PI)}">${mail(453, 300 + flow * (110 + active * 69), 0.68)}</g>`;
  if (asset === "food" || asset === "ingredients")
    return `<ellipse cx="360" cy="643" rx="240" ry="38" fill="${C.border}" opacity=".5"/><ellipse cx="360" cy="563" rx="237" ry="102" fill="${C.white}" stroke="${C.teal}" stroke-width="4"/><ellipse cx="360" cy="563" rx="202" ry="76" fill="${C.mint}"/>${[0, 1, 2].map((i) => `<g opacity="${p(i * 0.3)}" transform="translate(0 ${(1 - p(i * 0.3)) * -45})"><circle cx="${232 + i * 128}" cy="${i === 1 ? 515 : 551}" r="55" fill="${i === 1 ? C.teal : C.orange}"/><path d="m${205 + i * 128} ${i === 1 ? 507 : 543} 17-12 25 16" stroke="${C.white}" stroke-opacity=".65" stroke-width="4" fill="none" stroke-linecap="round"/></g>`).join("")}<path d="M227 428q-23-30 0-57m130 47q-23-30 0-57m130 70q-23-30 0-57" stroke="${C.teal}" stroke-width="5" opacity="${0.15 + 0.3 * (reduced ? 1 : Math.sin(flow * Math.PI))}" fill="none" stroke-linecap="round" transform="translate(0 ${reduced ? 0 : -flow * 24})"/>`;
  if (asset === "transport")
    return `<path d="m230 674 50-84m210 84-50-84M260 634h200M245 656h230" stroke="${C.teal}" stroke-width="5"/><g transform="translate(${reduced ? 0 : Math.sin(flow * Math.PI) * 5} 0)"><rect x="208" y="318" width="304" height="298" rx="55" fill="${C.white}" stroke="${C.teal}" stroke-width="5"/><rect x="232" y="352" width="256" height="124" rx="20" fill="${C.mint}"/><path d="M360 353v124M236 508h248" stroke="${C.teal}" stroke-width="4"/><circle cx="256" cy="553" r="17" fill="${C.orange}"/><circle cx="464" cy="553" r="17" fill="${C.orange}"/><rect x="325" y="524" width="70" height="67" rx="10" fill="${C.tint}"/></g><g opacity="${p(0.8)}"><rect x="479" y="470" width="117" height="156" rx="14" fill="${C.tint}" stroke="${C.orange}" stroke-width="3"/>${[0, 1, 2, 3].map((i) => `<rect x="${496 + (i % 2) * 38}" y="${493 + Math.floor(i / 2) * 38}" width="26" height="26" fill="${C.teal}"/>`).join("")}<path d="M495 592h84" stroke="${C.orange}" stroke-width="5"/></g>`;
  if (asset === "calendar")
    return `${calendar(158, 348, 1.55)}<g opacity="${p(0.4)}"><circle cx="470" cy="565" r="98" fill="${C.tint}" stroke="${C.orange}" stroke-width="4"/><path d="M470 500v65l${reduced ? 48 : Math.cos(t * 0.35) * 48} ${reduced ? 0 : Math.sin(t * 0.35) * 48}" stroke="${C.teal}" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="470" cy="565" r="7" fill="${C.teal}"/></g>`;
  if (asset === "phone")
    return `<g transform="translate(${reduced ? 0 : -40 * p(1)} 0)"><rect x="250" y="318" width="220" height="342" rx="36" fill="${C.white}" stroke="${C.teal}" stroke-width="5"/><rect x="269" y="354" width="182" height="249" rx="18" fill="${C.mint}"/><path d="M321 337h77M343 630h34" stroke="${C.teal}" stroke-width="5" stroke-linecap="round"/><g opacity="${p(0.3)}">${mail(290, 416, 0.9)}</g></g><g opacity="${p(1)}"><circle cx="490" cy="563" r="66" fill="${C.tint}" stroke="${C.orange}" stroke-width="4"/><path d="m465 539 50 50m0-50-50 50" stroke="${C.orange}" stroke-width="7" stroke-linecap="round"/></g>`;
  if (asset === "notebook")
    return `<rect x="202" y="318" width="316" height="348" rx="26" fill="${C.white}" stroke="${C.teal}" stroke-width="4"/><path d="M253 319v346" stroke="${C.border}" stroke-width="3"/>${[0, 1, 2, 3].map((i) => `<path d="M187 ${367 + i * 77}h31" stroke="${C.teal}" stroke-width="7" stroke-linecap="round"/>`).join("")}${[0, 1, 2].map((i) => `<g opacity="${p(i * 0.55)}"><rect x="275" y="${363 + i * 89}" width="214" height="65" rx="12" fill="${i === active ? C.tint : C.mint}"/>${check(290, 395 + i * 89)}<path d="M342 ${394 + i * 89}h119" stroke="${C.teal}" stroke-width="5" stroke-linecap="round"/></g>`).join("")}`;
  if (asset === "savings")
    return `<rect x="149" y="420" width="405" height="232" rx="32" fill="${C.white}" stroke="${C.teal}" stroke-width="5"/><path d="M166 418v-26q0-24 24-24h310" stroke="${C.teal}" stroke-width="4" fill="none"/><rect x="441" y="486" width="137" height="87" rx="17" fill="${C.tint}" stroke="${C.orange}" stroke-width="4"/><circle cx="477" cy="530" r="10" fill="${C.orange}"/>${[0, 1, 2].map((i) => `<g opacity="${p(i * 0.4)}" transform="translate(0 ${reduced ? 0 : -55 * (1 - ease(((t - i * 0.5) % 3) / 1.1))})"><circle cx="${238 + i * 73}" cy="358" r="34" fill="${C.tint}" stroke="${C.orange}" stroke-width="4"/><circle cx="${238 + i * 73}" cy="358" r="22" fill="none" stroke="${C.orange}" stroke-width="2"/></g>`).join("")}`;
  if (asset === "monkey")
    return `<g transform="translate(360 485)"><circle cx="-110" cy="0" r="38" fill="${C.tint}" stroke="${C.teal}" stroke-width="4"/><circle cx="110" cy="0" r="38" fill="${C.tint}" stroke="${C.teal}" stroke-width="4"/><ellipse cy="-8" rx="110" ry="128" fill="${C.tint}" stroke="${C.teal}" stroke-width="4"/><path d="M0-50Q-85-90-79 35Q-75 110 0 104Q75 110 79 35Q85-90 0-50" fill="${C.white}"/><circle cx="-38" cy="0" r="10" fill="${C.teal}"/><circle cx="38" cy="0" r="10" fill="${C.teal}"/><path d="M-30 59q30 18 60 0" stroke="${C.teal}" stroke-width="5" fill="none"/></g>`;
  return "";
}
/** Shared geometry for encoded frames and browser playback. Labels remain native shaped text. */
export function editorialFrameSvg(
  project: VideoProject,
  raw: VideoScene,
  time: number,
  caption?: VideoCaption,
  reduced = false,
) {
  if (!Number.isFinite(time) || time < raw.start || time >= raw.end)
    throw Error("Invalid editorial frame time");
  const scene = editorialScene(project, raw),
    asset = editorialAsset(project, raw),
    elapsed = time - scene.start,
    duration = scene.end - scene.start;
  const spoken = (caption?.text ?? "").normalize("NFC").toLocaleLowerCase();
  const match = scene.labels.findIndex((label) =>
    spoken.includes(label.normalize("NFC").toLocaleLowerCase()),
  );
  const active = reduced
    ? Math.max(0, scene.labels.length - 1)
    : match >= 0
      ? match
      : Math.min(
          Math.max(0, scene.labels.length - 1),
          Math.floor((elapsed / duration) * Math.max(1, scene.labels.length)),
        );
  const source = sceneSource(project, raw, raw.title);
  const cooking =
    asset === "cooking-action"
      ? cookingFrame(
          source,
          project.script.content,
          raw,
          time,
          caption,
          reduced,
        )
      : undefined;
  const ordinal = Math.max(
    0,
    project.scenes.findIndex((s) => s.id === raw.id),
  );
  const planned = asset.startsWith("planned-")
    ? visualPlan(project, raw)
    : undefined;
  const plannedCue = planned
    ? plannedProgress(planned, scene, time, caption)
    : undefined;
  const diagram =
    planned && plannedCue
      ? plannedIllustration(
          planned,
          plannedCue.index,
          plannedCue.progress,
          reduced,
          plannedCue.nodeProgress,
        )
      : cooking
        ? cookingIllustration(cooking, reduced)
        : asset === "binary-search"
          ? binarySearchIllustration(project, raw, time, reduced)
          : asset === "search"
            ? searchIllustration(
                elapsed / duration,
                reduced,
                /linear|लीनियर|लिनियर/iu.test(spoken) &&
                  !/binary|बाइनरी/iu.test(spoken)
                  ? "linear"
                  : /binary|बाइनरी/iu.test(spoken) &&
                      !/linear|लीनियर|लिनियर/iu.test(spoken)
                    ? "binary"
                    : "both",
              )
            : asset === "inbox"
              ? inboxIllustration(
                  inboxScene(source, ordinal, project.scenes.length),
                  elapsed,
                  reduced,
                  active,
                )
              : (semanticIllustration(
                  asset,
                  source,
                  project.script.content,
                  elapsed,
                  reduced,
                ) ?? subject(asset, elapsed, reduced, active));
  if (project.templateVersion === EDITORIAL_VIDEO_STYLE)
    return storyFrame(
      project,
      scene,
      asset,
      storyIllustration(asset, source, spoken, elapsed, reduced) || diagram,
      time,
      active,
      reduced,
    );
  const enter = reduced ? 1 : ease(elapsed / 0.65),
    cardCount = Math.max(1, scene.labels.length),
    cols = cardCount > 3 ? 3 : cardCount,
    w = (592 - (cols - 1) * 12) / cols;
  let cards = "";
  for (let i = 0; i < cardCount; i++) {
    const concept = asset === "concept",
      multi = concept && cardCount > 3,
      cw = (592 - 16) / 2,
      x = concept
        ? multi
          ? 64 + (i % 2) * (cw + 16)
          : 92
        : 64 + (i % cols) * (w + 12),
      y = concept
        ? multi
          ? 326 + Math.floor(i / 2) * 174
          : 330 + i * 133
        : 718 + Math.floor(i / cols) * 94,
      width = concept ? (multi ? cw : 536) : w,
      height = concept ? (multi ? 142 : 106) : 82;
    cards += `<g opacity="${reduced ? 1 : ease((elapsed - i * 0.16) / 0.55)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" fill="${i === active ? C.tint : C.white}" stroke="${i === active ? C.orange : C.border}" stroke-width="${i === active ? 3 : 2}"/><rect x="${x + 12}" y="${y + 12}" width="4" height="${height - 24}" rx="2" fill="${i === active ? C.orange : C.mint}"/></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="${C.paper}"/><path d="M64 270h592" stroke="${C.border}" stroke-width="2"/><path d="M64 270h${592 * (reduced ? 1 : Math.min(1, elapsed / duration))}" stroke="${C.orange}" stroke-width="4" stroke-linecap="round"/><g opacity="${enter}" transform="translate(0 ${24 * (1 - enter)})">${diagram}${cards}</g></svg>`;
}

export function editorialTextSlots(
  scene: VideoScene,
  caption: string | undefined,
  asset: string,
  version?: VideoTemplateVersion,
): TextSlot[] {
  const slots: TextSlot[] = [
    {
      x: 64,
      y: 90,
      width: 592,
      height: 166,
      fontSize: 48,
      minFontSize: 32,
      color: C.ink,
      text: scene.title,
      wholeWords: true,
    },
  ];
  if (asset === "search") {
    const hindi = /[\u0900-\u097f]/u.test(scene.title + " " + (caption ?? ""));
    slots.push({
      x: 64,
      y: 286,
      width: 592,
      height: 26,
      fontSize: 20,
      minFontSize: 18,
      color: C.teal,
      text: hindi
        ? "क्रमबद्ध डेमो ऐरे · लक्ष्य 26"
        : "Sorted demo array · find 26",
      wholeWords: true,
    });
    [
      hindi ? "लीनियर सर्च" : "Linear search",
      hindi ? "बाइनरी सर्च" : "Binary search",
    ].forEach((text, side) => {
      const x = side ? 370 : 64;
      slots.push({
        x: x + 17,
        y: 333,
        width: 252,
        height: 38,
        fontSize: 28,
        minFontSize: 23,
        color: C.ink,
        text,
        wholeWords: true,
      });
      slots.push({
        x: x + 17,
        y: 379,
        width: 252,
        height: 28,
        fontSize: 20,
        minFontSize: 18,
        color: C.teal,
        text: side
          ? hindi
            ? "आधा-आधा दायरा"
            : "Halve the range"
          : hindi
            ? "एक-एक आइटम"
            : "Check one by one",
        wholeWords: true,
      });
      SEARCH_DEMO.values.forEach((value, i) =>
        slots.push({
          x: x + 23 + (i % 4) * 64,
          y: 422 + Math.floor(i / 4) * 56,
          width: 46,
          height: 27,
          fontSize: 22,
          minFontSize: 20,
          color: C.ink,
          text: String(value),
          wholeWords: true,
        }),
      );
    });
  }
  if (version === EDITORIAL_VIDEO_STYLE)
    return storyTextSlots(scene, caption, asset, slots.slice(1));
  const n = Math.max(1, scene.labels.length),
    cols = n > 3 ? 3 : n,
    w = (592 - (cols - 1) * 12) / cols;
  scene.labels.forEach((text, i) => {
    const concept = asset === "concept",
      multi = concept && n > 3,
      c = multi ? 2 : 1,
      cw = (592 - (c - 1) * 16) / c;
    slots.push({
      x: concept
        ? multi
          ? 64 + (i % c) * (cw + 16)
          : 116
        : 86 + (i % cols) * (w + 12),
      y: concept
        ? multi
          ? 344 + Math.floor(i / c) * 174
          : 348 + i * 133
        : 736 + Math.floor(i / cols) * 94,
      width: concept ? (multi ? cw - 40 : 480) : w - 40,
      height: concept ? (multi ? 100 : 74) : 52,
      fontSize: concept ? 32 : 26,
      minFontSize: 20,
      color: C.teal,
      text,
      wholeWords: true,
    });
  });
  if (caption)
    slots.push({
      x: 80,
      y: 962,
      width: 560,
      height: 188,
      fontSize: 42,
      minFontSize: 34,
      color: C.white,
      text: caption,
      wholeWords: true,
    });
  return slots.map((slot) => ({
    ...slot,
    x: Math.round(slot.x),
    y: Math.round(slot.y),
    width: Math.round(slot.width),
    height: Math.round(slot.height),
  }));
}
