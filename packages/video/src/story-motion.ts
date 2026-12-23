import type { VideoProject, VideoScene } from "@creator-pulse/contracts";
import type { TextSlot } from "./templates.js";
import { plannedLayout, plannedTextSlots } from "./planned-motion.js";

const color = {
  night: "#122B2D",
  panel: "#E8F3EF",
  paper: "#FFF9ED",
  ink: "#193A3F",
  muted: "#46676B",
  aqua: "#66BCCA",
  blue: "#287D94",
  sand: "#D2AE78",
  orange: "#FFC373",
};
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;

const cycle = /जल\s*चक्र|\bwater cycle\b|\bjal chakra\b/iu;
const water = /पानी|जल[\p{M}]*\s|वर्षा|बारिश|\bwater\b|\brain\b|\bpaani\b/iu;
const phases = {
  infiltration: /रिसाव|समा|सोख|infiltrat|seeps? into|soaks? into/iu,
  runoff: /बहाव|अपवाह|बहकर|runoff|surface flow/iu,
  condensation:
    /संघन|बादल.*बूँद|जलवाष्प[^।.!?]{0,36}(?:ठंड|बूँद|बूंद)|condens|cloud droplets/iu,
  evaporation:
    /वाष्पीकरण|वाष्पन|भाप बन|जलवाष्प बन|सूख|evaporat|turns? into water vapou?r|bhaap ban|\b(?:dries|drying)\b/iu,
  rain: /वर्षण|बरस|बारिश|\brain\b|precipitat/iu,
  collection:
    /इकट्ठ|जमा होता|संग्रहण|\bcollects? in\b|\bpools? in\b|\bwater gathers in\b/iu,
};
const shoulders =
  /\bshoulder rolls?\b|\broll (?:your )?shoulders\b|कंधों?[^।.!?]{0,24}(?:घुमा|गोल)|\bkandh(?:e|on)\b[^.!?]{0,24}\bghuma/iu;
type Phase = keyof typeof phases;

function waterPhases(source: string) {
  if (
    /\bfalls? as rain\b|\brain falls\b|बारिश[^।]{0,12}गिर|बारिश बनकर गिर/iu.test(
      source,
    )
  )
    return ["rain" as const];
  const matches = (Object.keys(phases) as Phase[]).filter((key) =>
    phases[key].test(source),
  );
  return matches.length > 1
    ? matches.filter((phase) => phase !== "rain")
    : matches;
}

export function storySubject(source: string, context: string) {
  const [phase] = waterPhases(source);
  if (
    cycle.test(source) ||
    (phase && (cycle.test(context) || (phase !== "rain" && water.test(source))))
  )
    return "water-cycle";
  if (shoulders.test(source)) return "shoulder-roll";
  return undefined;
}

function shortPhrase(value: string) {
  let text = "";
  for (const { segment } of new Intl.Segmenter(undefined, {
    granularity: "word",
  }).segment(value.trim())) {
    if ((text + segment).length > 42) break;
    text += segment;
  }
  return text.trim().replace(/[,.।;:!?…]+$/u, "");
}

export function storyText(
  scene: VideoScene,
  source: string,
  subject: string,
  authoredLabels: boolean,
  authoredTemplate: boolean,
): VideoScene {
  if (authoredLabels) return scene;
  if (subject === "water-cycle") {
    const words =
      source.match(
        /जल\s*चक्र|वाष्पीकरण|वाष्पन|संघनन|वर्षण|सतही बहाव|सतही अपवाह|रिसाव|जलवाष्प|\bwater cycle\b|\b(?:evaporation|condensation|precipitation|infiltration|runoff|groundwater)\b/giu,
      ) ?? [];
    return { ...scene, labels: [...new Set(words)].slice(0, 3) };
  }
  if (subject === "shoulder-roll") {
    const phrase = source.match(shoulders)?.[0];
    return {
      ...scene,
      labels: phrase ? [shortPhrase(phrase)].filter(Boolean) : [],
    };
  }
  if (subject !== "concept") return scene;

  // Generic scenes use only clauses found in the approved source.
  const comparison = source.split(/\b(?:versus|instead of)\b|बनाम|के बजाय/iu);
  const comparisonLabels = comparison.map(shortPhrase).filter(Boolean);
  if (
    comparisonLabels.length === 2 &&
    (!authoredTemplate || scene.template === "comparison")
  )
    return { ...scene, template: "comparison", labels: comparisonLabels };
  const steps = source
    .split(
      /[,;।.!?]?\s*(?:\bthen\b|\bnext\b|\bas a result\b|\bleading to\b|\bwhich causes\b|फिर|उसके बाद|जिससे|नतीजतन)\s+/iu,
    )
    .map(shortPhrase)
    .filter(Boolean)
    .slice(0, 3);
  if (
    steps.length > 1 &&
    (!authoredTemplate ||
      scene.template === "timeline" ||
      scene.template === "steps")
  )
    return { ...scene, template: "steps", labels: steps };
  return { ...scene, labels: [] };
}

export function storyIllustration(
  subject: string,
  source: string,
  spoken: string,
  elapsed: number,
  reduced: boolean,
) {
  if (subject === "shoulder-roll") {
    const lift = reduced ? 0 : Math.sin(elapsed * 2.5) * 11;
    const arrows = [-1, 1]
      .map(
        (direction) =>
          `<g transform="translate(${360 + direction * 132} 500) scale(${direction} 1)"><path d="M-24 17A42 42 0 1 1 26-20" fill="none" stroke="${color.blue}" stroke-width="8" stroke-linecap="round" stroke-dasharray="162" stroke-dashoffset="${reduced ? 0 : 144 * (1 - ease(elapsed / 1.25))}"/><path d="m9-19 18-2 1-17" fill="none" stroke="${color.blue}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`,
      )
      .join("");
    return `<ellipse cx="360" cy="646" rx="200" ry="25" fill="#C8DDDA"/><path d="M248 608h224v40M248 608v42" fill="none" stroke="${color.muted}" stroke-width="11" stroke-linecap="round"/><path d="M285 638v-71h150v71" fill="none" stroke="${color.ink}" stroke-width="20" stroke-linecap="round"/><path d="M294 576l-27-62m159 62 27-62" fill="none" stroke="${color.ink}" stroke-width="16" stroke-linecap="round"/><path d="M303 577v-65q57-35 114 0v65Z" fill="${color.blue}"/><circle cx="360" cy="408" r="49" fill="${color.sand}" stroke="${color.ink}" stroke-width="7"/><path d="M271 ${511 - lift}Q360 441 449 ${511 - lift}" fill="none" stroke="${color.ink}" stroke-width="20" stroke-linecap="round"/><circle cx="271" cy="${511 - lift}" r="14" fill="${color.orange}"/><circle cx="449" cy="${511 - lift}" r="14" fill="${color.orange}"/>${arrows}`;
  }
  if (subject !== "water-cycle") return "";
  const initial = waterPhases(source);
  const spokenPhases = reduced
    ? []
    : waterPhases(spoken).filter((phase) => initial.includes(phase));
  const focus = spokenPhases.length ? spokenPhases : initial;
  const active = (name: Phase) => !focus.length || focus.includes(name);
  const flow = reduced ? 0.5 : (elapsed % 2.8) / 2.8;
  const drop = (x: number, y: number, r = 7) =>
    `<path d="M${x} ${y - r * 1.5}q-${r * 2} ${r * 2} 0 ${r * 2}q${r * 2} 0 0-${r * 2}Z" fill="${color.blue}"/>`;
  const arrow = (curve: string, tip: string, name: Phase) =>
    `<g opacity="${active(name) ? 1 : 0.13}"><path d="${curve}" pathLength="100" fill="none" stroke="${color.blue}" stroke-width="7" stroke-linecap="round" stroke-dasharray="11 9" stroke-dashoffset="${reduced ? 0 : -flow * 40}"/><path d="${tip}" fill="none" stroke="${color.blue}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const collection = focus.includes("collection")
    ? `<g data-water-collection="true"><ellipse cx="183" cy="584" rx="${38 + 41 * flow}" ry="${7 + 10 * flow}" fill="none" stroke="${color.blue}" stroke-width="4" opacity="${1 - flow}"/><path d="M330 567q-65 18-106 18m14-10-14 10 14 8" fill="none" stroke="${color.blue}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="10 7" stroke-dashoffset="${-flow * 34}"/></g>`
    : "";
  return `<circle cx="153" cy="381" r="35" fill="${color.orange}"/><path d="M71 577q94-37 164 0t164 9q88-17 244-68v142H71Z" fill="#84BC9B"/><path d="M71 616q131-18 215 0t169-5q94-11 188-42v92H71Z" fill="${color.sand}"/><path d="M79 641q160-15 323 0t232-17" fill="none" stroke="#8D7959" stroke-opacity=".54" stroke-width="4"/><path d="M74 563q71-25 138 0t98 17q-36 35-119 33q-105 0-117-19Z" fill="${color.aqua}" stroke="${color.blue}" stroke-width="3"/><path d="M441 558q59-15 173-55l23 16q-124 25-188 64Z" fill="${color.aqua}"/><path d="M371 429a33 33 0 0 1 8-65a57 57 0 0 1 101 18a24 24 0 0 1 38 28a30 30 0 0 1-24 19Z" fill="${color.paper}" stroke="${active("condensation") ? color.blue : "#AEC9C7"}" stroke-width="5"/>${collection}${arrow("M191 548Q221 487 295 446", "M270 448l27-6-10 25", "evaporation")}${arrow("M425 549q-4 45-24 80", "M398 609l3 22 20-9", "infiltration")}${arrow("M597 527l-133 55", "M489 581l-27 2 11-20", "runoff")}${[0, 1, 2].map((i) => `<g opacity="${active("rain") ? 0.96 : 0.16}">${drop(394 + i * 37, 453 + ((flow + i * 0.2) % 1) * 55)}</g>`).join("")}${[0, 1, 2].map((i) => `<circle cx="${435 + (i - 1) * (28 - 15 * flow)}" cy="${402 - (i % 2) * 12}" r="${4 + i + flow * 2}" fill="${color.blue}" opacity="${active("condensation") ? 0.77 : 0.12}"/>`).join("")}`;
}

function tiles(scene: VideoScene, asset: string) {
  if (plannedLayout(asset)) return [];
  if (asset !== "concept")
    return scene.labels.map((text, i) => {
      const count = Math.min(3, scene.labels.length);
      const width = (608 - (count - 1) * 12) / count;
      return {
        text,
        x: 56 + (i % 3) * (width + 12),
        y: (asset === "binary-search" ? 870 : 719) + Math.floor(i / 3) * 85,
        width,
        height: 69,
      };
    });
  if (scene.template === "comparison" && scene.labels.length >= 2) {
    return scene.labels.slice(0, 4).map((text, i) => ({
      text,
      x: 70 + (i % 2) * 305,
      y: 355 + Math.floor(i / 2) * 170,
      width: 275,
      height: scene.labels.length > 2 ? 151 : 235,
    }));
  }
  return scene.labels.map((text, i) => ({
    text,
    x: 101,
    y: 317 + i * 117,
    width: 518,
    height: 91,
  }));
}

export function storyFrame(
  project: VideoProject,
  scene: VideoScene,
  asset: string,
  diagram: string,
  time: number,
  active: number,
  reduced: boolean,
) {
  const elapsed = time - scene.start;
  const enter = reduced ? 1 : ease(elapsed / 0.6);
  const duration = project.scenes.at(-1)?.end ?? scene.end;
  const slot = tiles(scene, asset);
  const segmentedProgress = project.scenes
    .map(
      (beat) =>
        `<path d="M${56 + (612 * beat.start) / duration} 65H${53 + (612 * beat.end) / duration}" stroke="#547576" stroke-width="3" stroke-linecap="round"/>`,
    )
    .join("");
  const progress = 56 + (612 * (reduced ? scene.end : time)) / duration;
  const binary = asset === "binary-search";
  const diagramPanel =
    asset !== "concept"
      ? `<rect x="42" y="281" width="636" height="421" rx="34" fill="${color.panel}"/><path d="M65 666q257 23 590-6" fill="none" stroke="#CADFDA" stroke-width="2" opacity=".55"/>`
      : slot.length
        ? `<rect x="53" y="286" width="614" height="${Math.max(386, slot.length * 117 + 41)}" rx="34" fill="#20464A"/>`
        : `<path d="M90 402v-68h102m438 254v68H528" fill="none" stroke="#508184" stroke-width="4" stroke-linecap="round"/><circle cx="548" cy="376" r="34" fill="#3B6569" opacity=".45"/>`;
  const cards = slot
    .map(
      ({ x, y, width, height }, i) =>
        `<g opacity="${reduced ? 1 : ease((elapsed - i * 0.14) / 0.45)}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="19" fill="${i === active ? color.orange : color.paper}"/>${
          asset === "concept" && scene.template !== "comparison" && i > 0
            ? `<path d="M360 ${y - 25}v16m-6-7 6 7 6-7" stroke="${i <= active ? color.orange : "#82A8A6"}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
            : ""
        }</g>`,
    )
    .join("");
  const focus = asset === "concept" ? slot[active] : undefined;
  const emphasis =
    focus && slot.length > 1
      ? `<rect x="${focus.x + 17}" y="${focus.y + focus.height - 8}" width="${(focus.width - 34) * (reduced ? 1 : ease(elapsed / 0.85))}" height="3" rx="1.5" fill="${color.ink}" opacity=".62"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="${binary ? color.paper : color.night}"/>${segmentedProgress}<path d="M56 65H${Math.max(56, progress)}" stroke="${binary ? "#A24C08" : color.orange}" stroke-width="3" stroke-linecap="round"/><g opacity="${enter}" transform="translate(0 ${16 * (1 - enter)})">${diagramPanel}${diagram}${cards}${emphasis}</g></svg>`;
}

export function storyTextSlots(
  scene: VideoScene,
  caption: string | undefined,
  asset: string,
  searchSlots: TextSlot[],
) {
  const focused = asset === "concept" && !scene.labels.length;
  const title: TextSlot = {
    x: 55,
    y: focused ? 402 : 102,
    width: 610,
    height: focused ? 185 : 155,
    fontSize: focused ? 61 : 49,
    minFontSize: 32,
    color: asset === "binary-search" ? color.ink : color.paper,
    text: scene.title,
    wholeWords: true,
  };
  const layout = plannedLayout(asset);
  const labels: TextSlot[] = layout
    ? plannedTextSlots(scene, layout)
    : tiles(scene, asset).map(({ x, y, width, height, text }) => ({
        x: Math.round(x + 14),
        y: y + 9,
        width: Math.round(width - 28),
        height: height - 18,
        fontSize: asset === "concept" ? 36 : 28,
        minFontSize: 22,
        color: color.ink,
        text,
        wholeWords: true,
      }));
  return [
    title,
    ...searchSlots,
    ...labels,
    ...(caption
      ? [
          {
            x: 80,
            y: 962,
            width: 560,
            height: 188,
            fontSize: 42,
            minFontSize: 34,
            color: "#FFFFFF",
            text: caption,
            wholeWords: true,
          },
        ]
      : []),
  ];
}
