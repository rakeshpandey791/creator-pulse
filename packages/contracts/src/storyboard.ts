import { parseVisualPlan, type VisualPlan } from "./visual-plan.js";
import {
  videoObject,
  videoText,
  type VideoCaption,
  type VideoScene,
  type VideoTemplate,
} from "./video.js";
export const STORYBOARD_VERSION = "storyboard-v2" as const;
export const STORYBOARD_ASSETS = [
  "none",
  "phone",
  "notebook",
  "ingredients",
  "savings",
  "sequence",
  "monkey",
  "inbox",
  "food",
  "transport",
  "calendar",
  "concept",
  "search",
] as const;
export type StoryboardAsset = (typeof STORYBOARD_ASSETS)[number];
export type StoryboardBeat = {
  sourceStart: number;
  sourceEnd: number;
  title: string;
  labels: string[];
  template: VideoTemplate;
  assetKey: StoryboardAsset;
  visual?: VisualPlan;
};
export type Storyboard = {
  version: typeof STORYBOARD_VERSION;
  cacheKey: string;
  sourceHash: string;
  mode: "ai" | "fallback";
  provider: "groq" | "gemini" | "none";
  timing: "provisional" | "phrase_aligned" | "custom";
  narrationHash: string | null;
  phraseRefs: string[][];
  beats: StoryboardBeat[];
};
/** Stable UTF-16 offsets into the original approved text; never cut a word or mark sequence. */
export function storyboardUnits(content: string) {
  videoText(content, 12000, "approved script");
  const units: { start: number; end: number; text: string }[] = [];
  for (const part of new Intl.Segmenter(undefined, {
    granularity: "sentence",
  }).segment(content)) {
    if (part.segment.trim())
      units.push({
        start: part.index,
        end: part.index + part.segment.length,
        text: part.segment,
      });
  }
  if (!units.length) throw Error("No storyboard source");
  // Trailing whitespace belongs to the last source span.
  units[units.length - 1]!.end = content.length;
  return units;
}
const assetEvidence: Record<StoryboardAsset, RegExp> = {
  none: /[\s\S]/u,
  search:
    /\b(?:linear|binary)\s+(?:search|loop)\b|लीनियर\s*सर्च|लिनियर\s*सर्च|बाइनरी\s*सर्च|द्विआधारी\s*खोज/iu,
  inbox:
    /\be-?mails?\b|\binbox\b|\breply\b|\barchive\b|ईमेल|इनबॉक्स|मेलबॉक्स/iu,
  food: /\blitti\b|\bchokha\b|\bcook\w*\b|\brecipe\b|\bmeal\b|\bfood\b|लिट्टी|चोखा|खाना|भोजन|पकवान|रेसिपी/iu,
  transport:
    /\bmetro\b|\btrain\b|\bticket\b|\bbus\b|\btravel\w*\b|मेट्रो|ट्रेन|टिकट|यात्रा/iu,
  calendar:
    /\bmeeting\b|\bcalendar\b|\bschedul\w*\b|\bappointment\b|बैठक|कैलेंडर|मुलाकात/iu,
  concept: /[\s\S]/u,
  monkey:
    /\bmonkeys?\b|\bmacaques?\b|\blangurs?\b|\bvervets?\b|बंदर|मैकैक|लैंगूर|लंगूर|वर्वेट/iu,
  phone: /\bphone\b|\bmobile\b|फोन|फ़ोन|मोबाइल/iu,
  notebook: /\bnotebook\b|\bwrite\b|कॉपी|लिख|पढ़|पढ़/iu,
  ingredients:
    /ingredient|vegetable|meal|food|सब्ज|खाना बन|खाना पक|भोजन|सामग्री/iu,
  savings: /saving|expense|income|budget|बचत|खर्च|आय|पैस|बजट/iu,
  sequence: /first|then|next|पहले|फिर|क्रम|बाद/iu,
};
export function storyboardAssets(source: string) {
  const keys = STORYBOARD_ASSETS.filter((key) =>
    assetEvidence[key].test(source),
  );
  // Eating mentioned in an animal description is not an ingredient illustration.
  return keys.includes("monkey")
    ? keys.filter((key) => key !== "ingredients")
    : keys;
}
/** Derive grounded display labels and prevent empty comparison panels. */
export function storyboardVisual(
  source: string,
  asset: StoryboardAsset,
  template: VideoTemplate,
  labels: string[] = [],
) {
  const supported = storyboardAssets(source);
  const assetKey: StoryboardAsset = supported.includes("monkey")
    ? "monkey"
    : supported.includes(asset)
      ? asset
      : "none";
  let visible = [...labels];
  if (template === "comparison" && visible.length < 2) {
    const names =
      source.match(
        /लैंगूर\s+या\s+वर्वेट|लंगूर\s+या\s+वर्वेट|मैकैक|लैंगूर|लंगूर|वर्वेट|\bmacaques?\b|\blangurs?\b|\bvervets?\b/giu,
      ) ?? [];
    visible = [...new Set(names)].slice(0, 2);
    if (visible.length < 2) {
      const parts = source
        .split(/\bversus\b|\bcompared\b|\binstead\b|बनाम|तुलना|बजाय/iu)
        .map((x) => x.trim())
        .filter(Boolean);
      visible = parts.length === 2 ? parts.map(shortQuote) : [];
    }
  }
  return {
    assetKey,
    template:
      template === "comparison" && visible.length < 2
        ? ("opening" as const)
        : template,
    labels: visible,
  };
}
export function repairStoryboardVisuals(
  board: Storyboard,
  content: string,
): Storyboard {
  return {
    ...board,
    beats: board.beats.map((beat) => ({
      ...beat,
      ...storyboardVisual(
        content.slice(beat.sourceStart, beat.sourceEnd),
        beat.assetKey,
        beat.template,
        beat.labels,
      ),
    })),
  };
}
/** The model selects meaning/groups; readable text and geometry stay application-controlled. */
export function parseSemanticStoryboard(
  value: unknown,
  content: string,
  recoverVisuals = false,
) {
  const root = videoObject(value, ["scenes"]);
  if (!Array.isArray(root.scenes)) throw Error("Invalid semantic storyboard");
  const units = storyboardUnits(content);
  const visuals: (VisualPlan | undefined)[] = [];
  const scenes = root.scenes.map((raw) => {
    const item = videoObject(raw, ["from", "to", "assetKey", "visual"]);
    const from = Number(item.from),
      to = Number(item.to);
    if (
      !Number.isSafeInteger(item.from) ||
      !Number.isSafeInteger(item.to) ||
      from < 0 ||
      to <= from ||
      to > units.length
    )
      throw Error("Invalid semantic span");
    if (!STORYBOARD_ASSETS.includes(item.assetKey as StoryboardAsset))
      throw Error("Unknown storyboard asset");
    const source = content.slice(units[from]!.start, units[to - 1]!.end);
    let visual: VisualPlan | undefined;
    if (item.visual != null) {
      try {
        visual = parseVisualPlan(item.visual, source);
      } catch (error) {
        if (!recoverVisuals) throw error;
      }
    }
    visuals.push(visual);
    const template = /versus|compared|instead|बनाम|तुलना|बजाय/iu.test(source)
      ? "comparison"
      : assetEvidence.sequence.test(source)
        ? "timeline"
        : "opening";
    return {
      from,
      to,
      ...storyboardVisual(source, item.assetKey as StoryboardAsset, template),
      title: shortQuote(source),
    };
  });
  return parseStoryboardDraft({ scenes }, content).map((beat, i) => {
    const visual = visuals[i];
    return visual ? { ...beat, visual } : beat;
  });
}
/** Extractive labels deliberately prevent the model from adding new claims or chart values. */
export function parseStoryboardDraft(
  value: unknown,
  content: string,
): StoryboardBeat[] {
  const root = videoObject(value, ["scenes"]);
  const units = storyboardUnits(content);
  if (
    !Array.isArray(root.scenes) ||
    root.scenes.length < 1 ||
    root.scenes.length > 8
  )
    throw Error("Invalid storyboard count");
  let cursor = 0;
  const beats = root.scenes.map((raw) => {
    const item = videoObject(raw, [
      "from",
      "to",
      "title",
      "labels",
      "template",
      "assetKey",
    ]);
    const from = Number(item.from),
      to = Number(item.to);
    if (
      !Number.isSafeInteger(item.from) ||
      !Number.isSafeInteger(item.to) ||
      from !== cursor ||
      to <= from ||
      to > units.length
    )
      throw Error("Storyboard must cover consecutive source units");
    cursor = to;
    const sourceStart = units[from]!.start,
      sourceEnd = units[to - 1]!.end,
      source = content.slice(sourceStart, sourceEnd);
    const title = videoText(item.title, 32, "storyboard title");
    if (!Array.isArray(item.labels) || item.labels.length > 4)
      throw Error("Invalid storyboard labels");
    const labels = item.labels.map((label) =>
      videoText(label, 32, "storyboard label"),
    );
    for (const label of [title, ...labels]) {
      if (!source.includes(label))
        throw Error("Storyboard labels must quote the approved source");
      // Substring matching alone must not permit half a word or combining sequence.
      const boundaries = new Set(
        [
          ...new Intl.Segmenter(undefined, { granularity: "word" }).segment(
            source,
          ),
        ].flatMap((x) => [x.index, x.index + x.segment.length]),
      );
      let at = source.indexOf(label),
        valid = false;
      while (at >= 0) {
        if (boundaries.has(at) && boundaries.has(at + label.length)) {
          valid = true;
          break;
        }
        at = source.indexOf(label, at + 1);
      }
      if (!valid) throw Error("Storyboard labels must preserve whole words");
    }
    if (
      !["opening", "steps", "comparison", "timeline", "closing"].includes(
        String(item.template),
      )
    )
      throw Error("Unsupported storyboard template");
    if (
      !STORYBOARD_ASSETS.includes(item.assetKey as StoryboardAsset) ||
      !assetEvidence[item.assetKey as StoryboardAsset].test(source)
    )
      throw Error("Unsupported or ungrounded illustration");
    if (
      item.template === "comparison" &&
      !/versus|compared|instead|बनाम|तुलना|बजाय/iu.test(source)
    )
      throw Error("Unsupported comparison");
    if (
      ["steps", "timeline"].includes(String(item.template)) &&
      !assetEvidence.sequence.test(source)
    )
      throw Error("Unsupported sequence");
    return {
      sourceStart,
      sourceEnd,
      title,
      labels,
      template: item.template as VideoTemplate,
      assetKey: item.assetKey as StoryboardAsset,
    };
  });
  if (cursor !== units.length) throw Error("Storyboard dropped source text");
  return beats;
}
function shortQuote(source: string) {
  let text = "";
  for (const { segment } of new Intl.Segmenter(undefined, {
    granularity: "word",
  }).segment(source.trim())) {
    if ((text + segment).length > 32) break;
    text += segment;
  }
  if (!text.trim())
    throw Error("Shorten the first word before making a readable video");
  return text.trim();
}
export function fallbackStoryboard(content: string): StoryboardBeat[] {
  const units = storyboardUnits(content);
  const paragraphStarts = [0];
  for (let i = 1; i < units.length; i++) {
    const preceding = content.slice(units[i - 1]!.start, units[i]!.start);
    if (/\r?\n[\t ]*\r?\n\s*$/u.test(preceding)) paragraphStarts.push(i);
  }
  // Keep written beats together so captions within a paragraph don't
  // pull unrelated sentences from adjacent beats onto the same scene.
  const boundaries =
    paragraphStarts.length > 1
      ? [...paragraphStarts, units.length]
      : Array.from({ length: units.length + 1 }, (_, i) => i);
  const total = boundaries.length - 1;
  const count = Math.min(8, total);
  return Array.from({ length: count }, (_, i) => {
    const from = boundaries[Math.floor((i * total) / count)]!,
      to = boundaries[Math.floor(((i + 1) * total) / count)]!;
    const sourceStart = units[from]!.start,
      sourceEnd = units[to - 1]!.end;
    return {
      sourceStart,
      sourceEnd,
      title: shortQuote(content.slice(sourceStart, sourceEnd)),
      labels: [],
      template: "opening",
      assetKey: "none",
    };
  });
}
const normalized = (s: string) =>
  (
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}]+|\p{N}+(?:[.,]\p{N}+)*/gu) ?? []
  )
    .map((word) => word + "|")
    .join("");
/** Phrase boundaries come from audio timing only if the full caption transcript matches the source.
 * Otherwise the provisional weighted scene plan remains explicitly unaligned. */
export function storyboardTimeline(
  board: Storyboard,
  content: string,
  duration: number,
  captions: VideoCaption[] = [],
): {
  scenes: VideoScene[];
  timing: "phrase_aligned" | "provisional";
  phraseRefs: string[][];
} {
  if (!Number.isFinite(duration) || duration < 30 || duration > 60)
    throw Error("Invalid storyboard duration");
  const total = normalized(content).length;
  if (!total || !board.beats.length) throw Error("Invalid storyboard source");
  let previous = 0;
  const phrases = captions.map((c) => {
    if (
      !Number.isFinite(c.start) ||
      !Number.isFinite(c.end) ||
      c.start < previous ||
      c.end <= c.start ||
      c.end > duration
    )
      throw Error("Invalid phrase timing");
    previous = c.end;
    return c;
  });
  const exact =
    phrases.length > 0 &&
    normalized(phrases.map((c) => c.text).join(" ")) === normalized(content);
  const ranges: { start: number; end: number; caption: VideoCaption }[] = [];
  let offset = 0;
  for (const c of phrases) {
    const start = offset;
    offset += normalized(c.text).length;
    ranges.push({ start, end: offset, caption: c });
  }
  const groups: {
    beat: StoryboardBeat;
    index: number;
    refs: string[];
    start: number;
    end: number;
  }[] = [];
  for (const [index, beat] of board.beats.entries()) {
    const startOffset = normalized(content.slice(0, beat.sourceStart)).length,
      endOffset = normalized(content.slice(0, beat.sourceEnd)).length;
    const refs = exact
      ? ranges.filter((r) => r.end > startOffset && r.start < endOffset)
      : [];
    const first = refs[0],
      last = refs.at(-1);
    if (exact && (!first || !last)) throw Error("Empty aligned scene");
    const start = exact
      ? first!.caption.start
      : (startOffset / total) * duration;
    const end = exact ? last!.caption.end : (endOffset / total) * duration;
    const prev = groups.at(-1);
    // A spoken phrase spanning multiple source beats is one visual beat, not conflicting timestamps.
    if (exact && prev && start < prev.end) {
      prev.end = end;
      prev.refs = [
        ...new Set([...prev.refs, ...refs.map((r) => r.caption.id)]),
      ];
    } else
      groups.push({
        beat,
        index,
        refs: refs.map((r) => r.caption.id),
        start,
        end,
      });
  }
  if (!exact) {
    const weights = groups.map(
      (g) =>
        normalized(content.slice(g.beat.sourceStart, g.beat.sourceEnd)).length,
    );
    const sum = weights.reduce((a, b) => a + b, 0);
    let cursor = 0;
    groups.forEach((g, i) => {
      g.start = cursor;
      cursor += 1.5 + ((duration - groups.length * 1.5) * weights[i]!) / sum;
      g.end = cursor;
    });
  }
  const scenes: VideoScene[] = groups.map((g, i) => ({
    id: `story-${g.index + 1}`,
    template: g.beat.template,
    title: g.beat.title,
    labels: g.beat.labels,
    start: i === 0 ? 0 : g.start,
    end: i === groups.length - 1 ? duration : groups[i + 1]!.start,
  }));
  if (exact && scenes.some((s) => s.end - s.start < 1.5))
    return {
      scenes: storyboardTimeline(board, content, duration).scenes,
      timing: "provisional" as const,
      phraseRefs: [] as string[][],
    };
  return {
    scenes,
    timing: exact ? ("phrase_aligned" as const) : ("provisional" as const),
    phraseRefs: exact ? groups.map((g) => g.refs) : [],
  };
}
