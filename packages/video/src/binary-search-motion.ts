import {
  getLanguage,
  isBinarySearchScene,
  isBinarySearchTopic,
  type VideoProject,
  type VideoScene,
} from "@creator-pulse/contracts";

const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];
const digits = "०१२३४५६७८९";
const number =
  /(?<=^|\s)(?:target(?: (?:number|value))?(?: is| of|\s*=)?|(?:find|want|look(?:ing)? for|search(?:ing)? for)(?: (?:the|a))?(?: (?:number|value))?|लक्ष्य(?: संख्या)?)\s*[:=]?\s*(-?[0-9०-९]{1,3}(?![0-9०-९]|[.,][0-9०-९])|zero|one|two|three|four|five|six|seven|eight|nine)(?=$|[\s.,;!?।])/iu;
const demoList =
  /\b(?:list|array) of ([3-9]|three|four|five|six|seven|eight|nine) numbers\b/iu;

function example(source: string) {
  const stated = number.exec(source)?.[1]?.toLowerCase();
  const target =
    stated === undefined
      ? 26
      : words.includes(stated)
        ? words.indexOf(stated)
        : Number(
            stated.replace(/[०-९]/gu, (digit) => String(digits.indexOf(digit))),
          );
  const list = /\[\s*(-?\d{1,3}(?:\s*,\s*-?\d{1,3}){2,8})\s*\]/u.exec(
    source,
  )?.[1];
  const values = list?.split(",").map(Number);
  const count = demoList.exec(source)?.[1]?.toLowerCase();
  const length =
    count === undefined
      ? 9
      : words.indexOf(count) >= 0
        ? words.indexOf(count)
        : Number(count);
  const targetIndex =
    count === undefined
      ? 3
      : Math.floor((Math.floor((length - 1) / 2) - 1) / 2);
  return {
    target,
    values:
      values && values.every((value, i) => !i || value >= values[i - 1]!)
        ? values
        : Array.from(
            { length },
            (_, i) =>
              target + (i - targetIndex) * (stated === undefined ? 6 : 1),
          ),
  };
}

export function binaryProbes(values: readonly number[], target: number) {
  const probes: { index: number; low: number; high: number; value: number }[] =
    [];
  let low = 0;
  let high = values.length - 1;
  while (low <= high) {
    const index = Math.floor((low + high) / 2);
    const value = values[index]!;
    probes.push({ index, low, high, value });
    if (value === target) break;
    if (value < target) low = index + 1;
    else high = index - 1;
  }
  return probes;
}

function cue(text: string) {
  if (demoList.test(text)) return "setup";
  if (/\bcheck the new middle\b/iu.test(text)) return "nextMidpoint";
  if (/\bcheck the middle\b/iu.test(text)) return "checkMidpoint";
  if (/\b(?:cut|split) the (?:list|array|range) in half\b/iu.test(text))
    return "halve";
  if (
    /\b(?:hypothetical example|worked example|for example|try (?:a|an) (?:quick )?example|(?:walk|work) through (?:an|this) example)\b|उदाहरण/iu.test(
      text,
    )
  )
    return "demo";
  if (
    /\b(?:target|number)[^.?!]{0,24}\b(?:smaller|less than|too low)\b|\b(?:mid(?:dle)?(?: value)?)[^.?!]{0,24}\b(?:larger|greater|too high)\b|लक्ष्य[^।]{0,20}छोटा/iu.test(
      text,
    )
  )
    return "discardRight";
  if (
    /\b(?:target|number)[^.?!]{0,24}\b(?:larger|greater|bigger|too high)\b|\b(?:mid(?:dle)?(?: value)?)[^.?!]{0,24}\b(?:smaller|less|too low)\b|लक्ष्य[^।]{0,20}बड़ा/iu.test(
      text,
    )
  )
    return "discardLeft";
  if (
    /\b(?:found (?:it|the target)|matches the target)\b|लक्ष्य मिल गया/iu.test(
      text,
    )
  )
    return "found";
  if (/\b(?:compare|comparison)\b|तुलना/iu.test(text)) return "compare";
  if (
    /\b(?:calculate (?:the )?(?:middle|midpoint)|middle index|left (?:plus|\+) right|divided by (?:2|two)|midpoint)\b|मध्य\s*सूचकांक|मिडपॉइंट/iu.test(
      text,
    )
  )
    return "midpoint";
  if (
    /\b(?:while|loop condition|left is less than or equal to right)\b|जब\s*तक/iu.test(
      text,
    )
  )
    return "bounds";
  return undefined;
}

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
const tween = (a: number, b: number, t: number) => a + (b - a) * t;

export function binarySearchFrameState(
  project: VideoProject,
  scene: VideoScene,
  time: number,
  reduced: boolean,
) {
  const { values, target } = example(project.script.content);
  const probes = binaryProbes(values, target);
  const cues = project.captions.flatMap((caption) => {
    const kind = cue(caption.text);
    const spokenValue = /\b(?:midpoint|middle value) is (-?\d{1,3})\b/iu.exec(
      caption.text,
    )?.[1];
    return kind
      ? [
          {
            kind,
            start: caption.start,
            value: spokenValue === undefined ? undefined : Number(spokenValue),
          },
        ]
      : [];
  });
  const elapsedCues = cues.filter((item) => item.start <= time);
  const setupIndex = elapsedCues.map((item) => item.kind).lastIndexOf("setup");
  const stepCues = elapsedCues.slice(Math.max(0, setupIndex));
  const current = stepCues.at(-1);
  // Uncaptioned and generic explanations get an illustrative walkthrough.
  const demo = stepCues.find((item) => item.kind === "demo");
  const clock = demo?.start ?? current?.start ?? scene.start;
  const elapsed = time - clock;
  const kind =
    demo || !cues.length
      ? "demo"
      : current?.kind === "setup"
        ? "intro"
        : (current?.kind ?? "intro");
  const terminal = probes.at(-1)!;
  const checks = probes.length + (terminal.value === target ? 0 : 1);
  const end = demo ? project.scenes.at(-1)!.end : scene.end;
  const beat =
    kind === "demo" ? Math.max(0, elapsed) / ((end - clock) / checks) : 0;
  const check = Math.floor(beat);
  const direction =
    kind === "discardRight" ? 1 : kind === "discardLeft" ? -1 : 0;
  const eligible = (value: number) => Math.sign(value - target) === direction;
  const spoken = probes.findIndex(
    (probe) =>
      probe.value === current?.value && (!direction || eligible(probe.value)),
  );
  const branch = !direction
    ? -1
    : spoken >= 0
      ? spoken
      : probes.findIndex((probe) => eligible(probe.value));
  const index =
    kind === "demo"
      ? Math.min(probes.length - 1, check)
      : kind === "found"
        ? probes.length - 1
        : Math.min(
            probes.length - 1,
            Math.max(
              branch,
              spoken,
              stepCues.filter((item) => item.kind === "nextMidpoint").length,
            ),
          );
  const probe = probes[index]!;
  const previous = probes[index - 1] ?? probe;
  const found =
    (kind === "demo" || kind === "found" || kind === "nextMidpoint") &&
    probe.value === target;
  const missing = kind === "demo" && check >= probes.length && !found;
  const discarding =
    branch >= 0 ||
    ((kind === "demo" || kind === "halve") &&
      probe.value !== target &&
      !missing);
  const slide = reduced
    ? 1
    : ease(kind === "demo" ? (beat - check) * 4 : elapsed / 0.55);
  const shrink = !discarding
    ? 0
    : reduced
      ? 1
      : ease(
          kind === "demo"
            ? (beat - check - 0.56) / 0.35
            : (elapsed - 0.85) / 0.7,
        );
  return {
    values,
    target,
    kind,
    probe,
    previous,
    found,
    missing,
    slide,
    shrink,
    discarding,
    low: probe.value < target ? probe.index + 1 : probe.low,
    high: probe.value > target ? probe.index - 1 : probe.high,
  };
}

export function binarySearchTitle(project: VideoProject) {
  return hindi(project) ? "बाइनरी सर्च" : "Binary search";
}

function hindi(project: VideoProject) {
  return getLanguage(project.script.language)?.script === "Devanagari";
}

export function isBinarySearchFrame(
  project: VideoProject,
  scene: VideoScene,
  source: string,
) {
  if (/\blinear\s+(?:search|loop)\b|लीनियर\s*सर्च|लिनियर\s*सर्च/iu.test(source))
    return false;
  if (isBinarySearchScene(source, project.script.content)) return true;
  if (
    isBinarySearchTopic(project.script.content) &&
    /\b(?:list of|sorted|log\s*n|check the (?:new )?middle|cut the list in half)\b/iu.test(
      source,
    )
  )
    return true;
  return project.captions.some(
    (caption) =>
      caption.start < scene.end &&
      caption.end > scene.start &&
      isBinarySearchScene(caption.text, project.script.content),
  );
}

const colors = {
  ink: "#193A3F",
  muted: "#4B676A",
  orange: "#F8B962",
  paper: "#FFFDF5",
  green: "#9FE0AD",
  line: "#A7BFBD",
};

function text(
  x: number,
  y: number,
  size: number,
  value: string,
  color = colors.ink,
  weight = 600,
) {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-family="Noto Sans Devanagari, system-ui, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${value}</text>`;
}

/** Fixed SVG labels and numeric state move with the browser diagram and the export. */
export function binarySearchIllustration(
  project: VideoProject,
  scene: VideoScene,
  time: number,
  reduced: boolean,
) {
  const state = binarySearchFrameState(project, scene, time, reduced);
  const {
    values,
    target,
    probe,
    previous,
    kind,
    found,
    missing,
    shrink,
    slide,
    discarding,
    low,
    high,
  } = state;
  const localized = hindi(project);
  const tr = (en: string, hi: string) => (localized ? hi : en);
  const gap = Math.min(108, 568 / values.length);
  const cellWidth = gap - 8;
  const x = (i: number) => 360 + (i - (values.length - 1) / 2) * gap;
  const pointer = tween(x(previous.index), x(probe.index), slide);
  const y = 466 - (1 - slide) * 21;
  const rangeStart = tween(x(previous.low), x(probe.low), slide);
  const rangeEnd = tween(x(previous.high), x(probe.high), slide);
  const left = tween(rangeStart, x(low), shrink);
  const right = tween(rangeEnd, x(high), shrink);
  const hasPointer = kind !== "intro" && kind !== "bounds" && !missing;
  const accent = found ? colors.green : colors.orange;
  const cells = values
    .map((value, i) => {
      const outside = i < probe.low || i > probe.high;
      const dropping = discarding && (i < low || i > high);
      const active = hasPointer && i === probe.index;
      const alpha = missing
        ? 0.23
        : outside
          ? 0.28
          : dropping
            ? 1 - shrink * 0.72
            : 1;
      const cx = x(i);
      const fill = active ? accent : colors.paper;
      const numberSize =
        String(value).length > 2 ? 25 : Math.min(42, cellWidth * 0.57);
      return `<g opacity="${alpha}" transform="translate(0 ${dropping && !active ? shrink * 7 : 0})"><rect x="${cx - cellWidth / 2}" y="490" width="${cellWidth}" height="65" rx="10" fill="${fill}" stroke="${active ? colors.ink : colors.line}" stroke-width="${active ? 3 : 1.5}"/>${text(cx, 536, numberSize, String(value), colors.ink, 700)}${text(cx, 584, 21, String(i), colors.muted, 500)}${(outside || dropping) && !active ? `<path d="M${cx - cellWidth / 2 + 8} 523h${cellWidth - 16}" stroke="${colors.muted}" stroke-width="2" opacity="${outside ? 1 : shrink}"/>` : ""}</g>`;
    })
    .join("");
  const bounds =
    !missing && left <= right
      ? `<path d="M${left - 24} 617v12H${right + 24}v-12" fill="none" stroke="#287D75" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${Math.abs(left - right) < 40 ? text((left + right) / 2, 656, 18, "L / R", colors.muted) : text(left, 656, 18, "L", colors.muted) + text(right, 656, 18, "R", colors.muted)}`
      : "";
  const relation = `${target} ${target < probe.value ? "&lt;" : target > probe.value ? "&gt;" : "="} ${probe.value}`;
  let headline = tr("Start with a sorted array", "क्रमबद्ध ऐरे से शुरू करें");
  let detail = tr(
    "Find the target without checking every cell.",
    "हर खाने को देखे बिना लक्ष्य खोजें।",
  );
  if (missing) {
    headline = tr("Target not found", "लक्ष्य नहीं मिला");
    detail = tr("The search range is empty.", "खोज का दायरा खाली है।");
  } else if (found) {
    headline = tr(
      `Found ${target} at index ${probe.index}`,
      `${target} सूचकांक ${probe.index} पर मिला`,
    );
    detail = tr(
      "The midpoint value matches the target.",
      "मध्य मान लक्ष्य के बराबर है।",
    );
  } else if (discarding) {
    const keepRight = probe.value < target;
    headline = relation;
    detail = keepRight
      ? tr("Keep right · L = mid + 1", "दायाँ हिस्सा रखें · L = mid + 1")
      : tr("Keep left · R = mid − 1", "बायाँ हिस्सा रखें · R = mid − 1");
  } else if (
    kind === "midpoint" ||
    kind === "nextMidpoint" ||
    kind === "checkMidpoint"
  ) {
    headline =
      kind === "midpoint"
        ? `mid = floor((${probe.low} + ${probe.high}) / 2) = ${probe.index}`
        : tr(`Check index ${probe.index}`, `सूचकांक ${probe.index} देखें`);
    detail = tr(
      `Index ${probe.index} holds ${probe.value}.`,
      `सूचकांक ${probe.index} पर ${probe.value} है।`,
    );
  } else if (
    kind === "compare" ||
    kind === "discardLeft" ||
    kind === "discardRight"
  ) {
    headline = relation;
    detail = tr(
      "Compare the target with the midpoint value.",
      "लक्ष्य की तुलना मध्य मान से करें।",
    );
  } else if (kind === "bounds") {
    headline = "L ≤ R";
    detail = tr(
      "Search between the left and right bounds.",
      "बाईं और दाईं सीमा के बीच खोजें।",
    );
  }
  return `${text(360, 333, 23, tr("SORTED ARRAY · WORKED EXAMPLE", "क्रमबद्ध ऐरे · उदाहरण"), colors.muted, 700)}<rect x="234" y="353" width="252" height="47" rx="23" fill="#D0E5DE"/>${text(360, 385, 26, tr(`Target ${target}`, `लक्ष्य ${target}`))}${cells}${bounds}${hasPointer ? `<g transform="translate(${pointer} ${y})">${text(0, -28, 19, "MID", colors.ink, 700)}<path d="M0 -18V13M-10 3L0 13L10 3" fill="none" stroke="#A24C08" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>` : ""}<rect x="61" y="737" width="598" height="126" rx="23" fill="#20464A"/>${text(360, 786, kind === "midpoint" ? 30 : 37, headline, found ? colors.green : colors.orange, 700)}${text(360, 830, 23, detail, "#ECF7F3", 500)}`;
}
