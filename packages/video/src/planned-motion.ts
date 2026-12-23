import {
  visualOutcome,
  type VideoCaption,
  type VideoScene,
  type VisualGlyph,
  type VisualLayout,
  type VisualPlan,
} from "@creator-pulse/contracts";
import type { TextSlot } from "./templates.js";

const ink = "#193A3F";
const accent = "#AD590F";
const pale = "#FDF8EC";
const mint = "#D7E8E0";
const border = "#8AAFAC";
const gold = "#FFE0AC";

const glyphPaths: Record<VisualGlyph, string> = {
  shape: "M16 3 28 10v12l-12 7-12-7V10Z M4 10l12 7 12-7M16 17v12",
  person: "M21 10a5 5 0 1 0-10 0 5 5 0 0 0 10 0ZM6 28v-4a10 10 0 0 1 20 0v4Z",
  group:
    "M20 9a4 4 0 1 0-8 0 4 4 0 0 0 8 0ZM8 26v-3a8 8 0 0 1 16 0v3ZM5 14a3.5 3.5 0 1 1 3-5m19 5a3.5 3.5 0 1 0-3-5M3 24v-3q0-4 5-5m21 8v-3q0-4-5-5",
  document: "M7 3h12l6 6v20H7ZM19 3v6h6M11 15h10m-10 5h10m-10 5h6",
  device: "M4 5h24v18H4ZM4 19h24M11 28h10m-5-5v5",
  clock: "M28 16a12 12 0 1 0-24 0 12 12 0 0 0 24 0ZM16 9v7l5 3",
  place:
    "M16 29s9-8 9-16a9 9 0 1 0-18 0c0 8 9 16 9 16Zm3-16a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z",
  book: "M16 9q-5-5-13-4v19q8-1 13 4q5-5 13-4V5q-8-1-13 4Zm0 0v19m-9-16q3 0 6 2m6 0q3-2 6-2",
  message: "M4 5h24v17H13l-7 5v-5H4ZM9 11h14m-14 5h9",
  network: "M16 10v5M8 23v-8h16v8M12 3h8v7h-8ZM4 23h8v6H4Zm16 0h8v6h-8Z",
  shield: "M16 3 27 7v9q0 8-11 13Q5 24 5 16V7Zm-5 13 4 4 7-8",
  sun: "M22 16a6 6 0 1 0-12 0 6 6 0 0 0 12 0ZM16 3v3m0 20v3M3 16h3m20 0h3M6 6l2 2m16 16 2 2M6 26l2-2M24 8l2-2",
  cloud: "M8 23a6 6 0 0 1 0-12 8 8 0 0 1 15-1 6.5 6.5 0 0 1 0 13Z",
  drop: "M16 3C14 9 7 16 7 21a9 9 0 0 0 18 0c0-5-7-12-9-18Zm-5 18c0 3 2 5 5 5",
  plant:
    "M16 28V15C8 17 4 12 4 5c8 0 12 4 12 10 0-6 4-10 12-10 0 7-4 12-12 10M9 28h14",
  box: "M4 10 16 4l12 6v15l-12 4-12-4Zm0 0 12 5 12-5m-12 5v14M10 7l12 6",
  gear: "M13 3h6l1 5 4 2 4-1 2 5-4 3-1 4 2 4-4 4-4-3-5 1-3 3-5-3 1-5-2-4-4-2 1-6 5-1 3-3Zm7 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z",
  link: "M11 17l-2 2a5 5 0 0 0 7 7l5-5a5 5 0 0 0 0-7m0 1 2-2a5 5 0 0 0-7-7l-5 5a5 5 0 0 0 0 7m2 1 6-6",
  target:
    "M28 16a12 12 0 1 0-24 0 12 12 0 0 0 24 0Zm-6 0a6 6 0 1 0-12 0 6 6 0 0 0 12 0Zm-6 0h.1",
  signal: "M4 28h24M7 24v-6m6 6V13m6 11V8m6 16V4",
  search: "M22 13a9 9 0 1 0-18 0 9 9 0 0 0 18 0Zm-2 7 8 8",
  lock: "M8 13V9a8 8 0 0 1 16 0v4M5 13h22v16H5Zm11 7v4",
  battery: "M3 9h23v15H3Zm23 4h3v7h-3M8 13v7m5-7v7m5-7v7",
  spark: "M16 3q1 11 13 13-12 2-13 13Q14 18 3 16 14 14 16 3Z",
  calendar: "M4 6h24v23H4Zm0 7h24M10 3v6m12-6v6M9 18h3m7 0h3m-13 6h3m7 0h3",
  wallet: "M4 8h24v20H4Zm0 0 18-5 1 5m5 7h-8a3 3 0 0 0 0 6h8m-7-3h.1",
  lens: "M3 16s5-9 13-9 13 9 13 9-5 9-13 9S3 16 3 16Zm18 0a5 5 0 1 0-10 0 5 5 0 0 0 10 0Z",
  flag: "M7 29V4m0 1q5-3 10 0t9 0v13q-4 3-9 0T7 18",
};

type Card = { x: number; y: number; width: number; height: number };
function cards(layout: VisualLayout, count: number): Card[] {
  if (layout === "focus") return [{ x: 176, y: 330, width: 368, height: 306 }];
  if (layout === "cycle")
    return [
      { x: 265, y: 302, width: 190, height: 151 },
      { x: 452, y: 516, width: 190, height: 151 },
      { x: 78, y: 516, width: 190, height: 151 },
    ];
  const width = count === 2 ? 219 : 169;
  const gap = count === 2 ? 92 : 43;
  const padding = (720 - width * count - gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => ({
    x: padding + i * (width + gap),
    y: 365,
    width,
    height: 240,
  }));
}

export function plannedLayout(asset: string): VisualLayout | undefined {
  switch (asset) {
    case "planned-focus":
      return "focus";
    case "planned-flow":
      return "flow";
    case "planned-comparison":
      return "comparison";
    case "planned-change":
      return "change";
    case "planned-cycle":
      return "cycle";
    default:
      return undefined;
  }
}

function norm(input: string) {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

export function plannedProgress(
  plan: VisualPlan,
  scene: VideoScene,
  time: number,
  caption?: VideoCaption,
) {
  const sceneProgress = (time - scene.start) / (scene.end - scene.start);
  if (caption) {
    const spoken = norm(caption.text);
    const matches = plan.nodes
      .flatMap(({ quote }, index) => {
        const at = ` ${spoken} `.indexOf(` ${norm(quote)} `);
        return at === -1 ? [] : [{ index, at }];
      })
      .sort((a, b) => a.at - b.at);
    if (matches.length) {
      const progress = Math.min(
        1,
        Math.max(0, (time - caption.start) / (caption.end - caption.start)),
      );
      const active = matches.findIndex(
        ({ at }) => at > progress * spoken.length,
      );
      const position =
        active < 0 ? matches.length - 1 : Math.max(0, active - 1);
      const current = matches[position]!;
      const from = current.at;
      const to = matches[position + 1]?.at ?? spoken.length;
      return {
        index: current.index,
        progress,
        nodeProgress: Math.max(
          0,
          Math.min(
            1,
            (progress * spoken.length - from) / Math.max(1, to - from),
          ),
        ),
      };
    }
  }
  const index = Math.min(
    plan.nodes.length - 1,
    Math.floor(sceneProgress * plan.nodes.length),
  );
  return {
    index,
    progress: sceneProgress,
    nodeProgress: sceneProgress * plan.nodes.length - index,
  };
}

function connector(
  from: Card,
  to: Card,
  active: boolean,
  progress: number,
  reduced: boolean,
) {
  const x1 = from.x + (from.x > to.x ? 0 : from.width);
  const x2 = to.x + (from.x > to.x ? to.width : 0);
  const y1 = from.y + from.height / 2;
  const y2 = to.y + to.height / 2;
  const dx = x2 - x1,
    dy = y2 - y1,
    length = Math.hypot(dx, dy);
  const start = 7,
    end = length - 7;
  const travel = start + (end - start - 7) * ((progress * 3) % 1);
  const color = active ? accent : border;
  return `<g transform="translate(${x1} ${y1}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})"><path d="M${start} 0H${end}" stroke="${color}" stroke-width="3" stroke-dasharray="7 5"/><path d="m${end - 9} -7 9 7-9 7" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>${active && !reduced ? `<circle cx="${travel}" r="5" fill="${accent}"/>` : ""}</g>`;
}

function outcomeIllustration(
  effect: NonNullable<ReturnType<typeof visualOutcome>>,
  x: number,
  y: number,
  radius: number,
  progress: number,
) {
  const t = 1 - (1 - Math.min(1, progress * 2.2)) ** 3;
  const scale = radius / 43;
  const position = `translate(${x} ${y}) scale(${scale})`;
  if (effect === "light-off") {
    const rays = `<path d="M0-39v-8m26 18 7-7m-59 7-7-7m65 30h9m-73 0h-9" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>`;
    return `<g data-visual-outcome="light-off" data-light-state="${t > 0.85 ? "off" : "on"}" transform="${position}"><circle r="40" fill="${gold}" opacity="${1 - t}"/><g opacity="${1 - t}">${rays}</g><path d="M-12 12c0-10-10-13-10-26a22 22 0 0 1 44 0c0 13-10 16-10 26l-2 9h-20Z" fill="#A8BDC0" stroke="${ink}" stroke-width="3"/><path d="M-12 12c0-10-10-13-10-26a22 22 0 0 1 44 0c0 13-10 16-10 26l-2 9h-20Z" fill="#FFD782" opacity="${1 - t}"/><path d="M-9 26H9m-5 6h-8" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/></g>`;
  }
  const ticket = (tx: number, ty: number, incoming = false) =>
    `<g transform="translate(${tx} ${ty})"><rect x="-12" y="-18" width="24" height="35" rx="6" fill="${incoming ? gold : mint}" stroke="${incoming ? accent : ink}" stroke-width="2.6"/><path d="M-6-7H6M-6 1H6M-6 9h7" stroke="${incoming ? accent : ink}" stroke-width="2.5" stroke-linecap="round"/></g>`;
  return `<g data-visual-outcome="join-queue" data-queue-state="${t > 0.85 ? "joined" : "entering"}" transform="${position}"><path d="M-55 31H50" fill="none" stroke="${border}" stroke-width="3" stroke-dasharray="5 6"/>${ticket(-45, 0)}${ticket(-14, 0)}${ticket(17, 0)}<rect x="34" y="-19" width="27" height="37" rx="6" fill="none" stroke="${accent}" opacity="${1 - t}" stroke-width="2" stroke-dasharray="4 3"/>${ticket(62 - 15 * t, 29 - 29 * t, true)}</g>`;
}

export function plannedIllustration(
  plan: VisualPlan,
  index: number,
  progress: number,
  reduced: boolean,
  nodeProgress: number,
) {
  const positions = cards(plan.layout, plan.nodes.length);
  const links =
    plan.layout === "comparison" || plan.layout === "focus"
      ? ""
      : positions
          .map((slot, i) => {
            const next =
              positions[i + 1] ??
              (plan.layout === "cycle" ? positions[0] : undefined);
            return next
              ? connector(
                  slot,
                  next,
                  index === i || index === i + 1,
                  progress,
                  reduced,
                )
              : "";
          })
          .join("");
  const nodes = positions
    .map(({ x, y, width, height }, i) => {
      const selected = index === i || plan.layout === "comparison";
      const cx = x + width / 2,
        cy = y + height * (height < 170 ? 0.32 : 0.37);
      const radius = height * 0.21;
      const pulse =
        selected && !reduced ? 1 + 0.075 * Math.sin(progress * Math.PI * 4) : 1;
      const scale = radius * 0.039 * pulse;
      const node = plan.nodes[i]!;
      const outcome = visualOutcome(node.quote);
      const graphic = outcome
        ? outcomeIllustration(
            outcome,
            cx,
            cy,
            radius,
            i < index || (index === i && reduced)
              ? 1
              : index === i
                ? nodeProgress
                : 0,
          )
        : `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${selected ? gold : "#C4DED4"}"/><path d="${glyphPaths[node.glyph]}" transform="translate(${cx - 16 * scale} ${cy - 16 * scale}) scale(${scale})" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
      return `<rect x="${x}" y="${y + 7}" width="${width}" height="${height}" rx="22" fill="#B7D1C6"/><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="22" fill="${selected ? pale : mint}" stroke="${selected ? accent : border}" stroke-width="${selected ? 3 : 2}"/>${graphic}`;
    })
    .join("");
  return `<g data-visual-layout="${plan.layout}" data-active-node="${index}">${links}${nodes}</g>`;
}

export function plannedTextSlots(
  scene: VideoScene,
  layout: VisualLayout,
): TextSlot[] {
  return cards(layout, scene.labels.length).flatMap(
    ({ x, y, width, height }, i) => {
      const text = scene.labels[i];
      return text
        ? [
            {
              x: Math.round(x + 9),
              y: Math.round(y + height * 0.58),
              width: width - 18,
              height: Math.floor(height * 0.38),
              fontSize: height < 170 ? 25 : 31,
              minFontSize: 17,
              color: ink,
              text,
              wholeWords: true,
            },
          ]
        : [];
    },
  );
}
