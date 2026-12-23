import { videoObject, videoText } from "./video.js";

export const VISUAL_LAYOUTS = [
  "focus",
  "flow",
  "comparison",
  "change",
  "cycle",
] as const;
export const VISUAL_GLYPHS = [
  "shape",
  "person",
  "group",
  "document",
  "device",
  "clock",
  "place",
  "book",
  "message",
  "network",
  "shield",
  "sun",
  "cloud",
  "drop",
  "plant",
  "box",
  "gear",
  "link",
  "target",
  "signal",
  "search",
  "lock",
  "battery",
  "spark",
  "calendar",
  "wallet",
  "lens",
  "flag",
] as const;

export type VisualLayout = (typeof VISUAL_LAYOUTS)[number];
export type VisualGlyph = (typeof VISUAL_GLYPHS)[number];

export interface VisualPlan {
  layout: VisualLayout;
  nodes: { quote: string; glyph: VisualGlyph }[];
}

const outcomes = [
  {
    effect: "light-off",
    glyph: "spark",
    phrase:
      /\b(?:lights?|lamps?|bulbs?)\s+(?:turns? off|switch(?:es)? off|go(?:es)? out)\b|\b(?:turn|switch) off (?:the )?(?:light|lamp|bulb)\b|(?:बत्ती|लाइट|रोशनी)\s+(?:बुझ(?:ती|ता| जाए)|बंद (?:होती|हो जाता|हो जाए))/giu,
  },
  {
    effect: "join-queue",
    glyph: "group",
    phrase:
      /\b(?:joins?|enters?) (?:the |a )?(?:waiting list|waitlist|queue)\b|(?:प्रतीक्षा सूची|वेटिंग लिस्ट|कतार) में (?:जुड़(?:ता|ती)|शामिल हो(?:ता|ती))/giu,
  },
] as const;

export function visualOutcome(quote: string) {
  return outcomes.find(({ phrase }) => !quote.matchAll(phrase).next().done)
    ?.effect;
}

/** Preserve distinct outcomes explicitly narrated inside a planned beat. */
export function completeVisualPlan(
  source: string,
  plan?: VisualPlan,
): VisualPlan | undefined {
  if (!visualOutcome(source)) return plan;
  const boundaries = new Set(
    [...words.segment(source)].flatMap(({ index, segment }) => [
      index,
      index + segment.length,
    ]),
  );
  const anchors = outcomes.flatMap(({ phrase, glyph }) =>
    [...source.matchAll(phrase)]
      .filter(
        ({ index, 0: text }) =>
          boundaries.has(index) && boundaries.has(index + text.length),
      )
      .slice(0, 1)
      .map((match) => ({
        quote: match[0],
        glyph,
        at: match.index,
      })),
  );
  if (!anchors.length) return plan;

  let cursor = 0;
  const context = (plan?.nodes ?? []).flatMap((node) => {
    const at = source.indexOf(node.quote, cursor);
    if (at < 0) return [];
    cursor = at + node.quote.length;
    return anchors.some(
      (anchor) => at < anchor.at + anchor.quote.length && anchor.at < cursor,
    )
      ? []
      : [{ ...node, at }];
  });
  const selected = [...anchors, ...context.slice(0, 3 - anchors.length)].sort(
    (a, b) => a.at - b.at,
  );
  const nodes = selected.map(({ quote, glyph }) => ({ quote, glyph }));
  const layout =
    nodes.length === 1
      ? "focus"
      : plan?.layout === "comparison" && nodes.length === 2
        ? "comparison"
        : "flow";
  return parseVisualPlan({ layout, nodes }, source);
}

const words = new Intl.Segmenter(undefined, { granularity: "word" });
function phrases(text: string, limit: number) {
  let result = "";
  for (const { segment } of words.segment(text.trim())) {
    if (result.length + segment.length > limit) break;
    result += segment;
  }
  return result.trim().replace(/[,.।;:!?…]+$/u, "");
}

export function parseVisualPlan(value: unknown, source: string): VisualPlan {
  const plan = videoObject(value, ["layout", "nodes"]);
  const layout = plan.layout as VisualLayout;
  if (!VISUAL_LAYOUTS.includes(layout) || !Array.isArray(plan.nodes))
    throw Error("Invalid visual plan");
  const min = layout === "focus" ? 1 : layout === "cycle" ? 3 : 2;
  const max =
    layout === "focus"
      ? 1
      : layout === "comparison" || layout === "change"
        ? 2
        : 3;
  if (plan.nodes.length < min || plan.nodes.length > max)
    throw Error("Invalid visual plan node count");

  const boundaries = new Set(
    [...words.segment(source)].flatMap(({ index, segment }) => [
      index,
      index + segment.length,
    ]),
  );
  let cursor = 0;
  const nodes = plan.nodes.map((raw) => {
    const node = videoObject(raw, ["quote", "glyph"]);
    const quote = videoText(node.quote, 32, "visual quote");
    const glyph = node.glyph as VisualGlyph;
    if (!VISUAL_GLYPHS.includes(glyph)) throw Error("Unsupported visual glyph");
    let at = source.indexOf(quote, cursor);
    while (
      at !== -1 &&
      (!boundaries.has(at) || !boundaries.has(at + quote.length))
    )
      at = source.indexOf(quote, at + 1);
    if (at === -1)
      throw Error("Visual quotes must be whole phrases in narration order");
    cursor = at + quote.length;
    return { quote, glyph };
  });
  return { layout, nodes };
}

const fallbackGlyphs: [VisualGlyph, RegExp][] = [
  ["clock", /\b(?:timer|countdown|clock|deadline)\b|समय|घड़ी/iu],
  ["signal", /\b(?:sensor|signal|detects motion)\b|सेंसर|संकेत/iu],
  [
    "spark",
    /\b(?:light turns on|light turns off|lights?|electricity)\b|रोशनी|बिजली/iu,
  ],
  ["gear", /\b(?:controller|circuit|machine|engine)\b|मशीन/iu],
  ["book", /\b(?:books?|catalog|library)\b|किताब|पुस्तक/iu],
  ["message", /\b(?:message|notification|reply|feedback)\b|संदेश|जवाब/iu],
  ["document", /\b(?:file|document|receipt|report|form)\b|दस्तावेज़|रिपोर्ट/iu],
  ["group", /\b(?:team|group|audience|community)\b|टीम|समूह/iu],
  ["person", /\b(?:person|child|student|customer)\b|बच्चा|ग्राहक/iu],
  ["wallet", /\b(?:money|budget|payment|savings)\b|बजट|पैसे/iu],
  ["plant", /\b(?:plant|tree|seed)\b|पौधा|पेड़|बीज/iu],
];

function fallbackNode(
  source: string,
  quote: string,
): VisualPlan["nodes"][number] {
  for (const [glyph, pattern] of fallbackGlyphs) {
    const match = source.match(pattern);
    if (match) return { quote: match[0], glyph };
  }
  return { quote, glyph: "shape" };
}

/** Narration-derived diagrams for an unavailable provider or a single short beat. */
export function fallbackVisualPlan(source: string, title: string): VisualPlan {
  const comparison = source.split(/\bversus\b|\bcompared with\b|बनाम/iu);
  const flow = source.split(
    /[,;।.!?]?\s*(?:\bthen\b|\bnext\b|\bwhich causes\b|\bleading to\b|\bas a result\b|फिर|उसके बाद|जिससे)\s+/iu,
  );
  const cue = (part: string) => {
    const quote = phrases(part, 32);
    return quote ? [fallbackNode(part, quote)] : [];
  };
  const sides = comparison.flatMap(cue);
  if (sides.length === 2)
    return {
      layout: "comparison",
      nodes: sides,
    };
  const steps = flow.flatMap(cue);
  if (steps.length >= 2)
    return {
      layout: "flow",
      nodes: steps.slice(0, 3),
    };
  return { layout: "focus", nodes: [fallbackNode(source, title)] };
}
