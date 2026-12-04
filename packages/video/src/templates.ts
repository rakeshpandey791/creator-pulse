import { type VideoTemplate } from "@creator-pulse/contracts";

export const VIDEO_STYLE = {
  version: "saffron-v1",
  width: 720,
  height: 1280,
  canvas: "#F7F5F0",
  ink: "#20201E",
  accent: "#C97822",
  border: "#E5E1D8",
  white: "#FFFFFF",
  safeMargin: 48,
} as const;
export type TextSlot = {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  minFontSize: number;
  color: string;
  text: string;
  wholeWords?: boolean;
};

/** Trusted, fixed geometry only. No user SVG, URLs, attributes or code are interpolated. */
export function diagramSvg(
  template: VideoTemplate,
  labelCount: number,
  progress: number,
  reducedMotion = false,
): string {
  if (
    !Number.isInteger(labelCount) ||
    labelCount < 0 ||
    labelCount > 6 ||
    !Number.isFinite(progress)
  )
    throw new Error("Invalid diagram data");
  const p = reducedMotion ? 1 : Math.max(0, Math.min(1, progress));
  const drift = reducedMotion ? 0 : Math.sin(p * Math.PI * 2) * 5;
  const stroke = VIDEO_STYLE.accent;
  let diagram: string;
  if (template === "steps" || template === "timeline") {
    const n = Math.max(1, labelCount);
    diagram =
      `<path d="M96 350V${350 + (n - 1) * 88}" stroke="${VIDEO_STYLE.border}" stroke-width="4"/>` +
      Array.from(
        { length: n },
        (_, i) =>
          `<circle cx="96" cy="${350 + i * 88}" r="${template === "steps" ? 19 : 10}" fill="${stroke}" opacity="${reducedMotion || p >= i / n ? 1 : 0.35}"/>`,
      ).join("");
  } else if (template === "comparison") {
    diagram = `<path d="M360 330V850" stroke="${VIDEO_STYLE.border}" stroke-width="3"/><rect x="62" y="305" width="276" height="560" rx="20" fill="white" stroke="${VIDEO_STYLE.border}"/><rect x="382" y="305" width="276" height="560" rx="20" fill="white" stroke="${stroke}"/>`;
  } else if (template === "opening") {
    diagram = `<g transform="translate(0 ${drift.toFixed(3)})"><rect x="264" y="325" width="192" height="272" rx="24" fill="white" stroke="${stroke}" stroke-width="8"/><path d="M310 380h100M310 430h100M310 480h65" stroke="${stroke}" stroke-width="8" stroke-linecap="round"/></g>`;
  } else if (template === "closing") {
    diagram = `<g transform="translate(0 ${drift.toFixed(3)})"><circle cx="360" cy="460" r="100" fill="white" stroke="${stroke}" stroke-width="7"/><path d="m310 460 35 35 70-80" fill="none" stroke="${stroke}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  } else throw new Error("Unsupported diagram template");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect width="720" height="1280" fill="${VIDEO_STYLE.canvas}"/>${diagram}</svg>`;
}

export function textSlots(
  template: VideoTemplate,
  title: string,
  labels: string[],
  caption?: string,
  modern = false,
  typography = false,
): TextSlot[] {
  const slots: TextSlot[] = [
    {
      x: 60,
      y: typography ? 360 : 90,
      width: 600,
      height: typography ? 260 : 180,
      fontSize: typography ? 52 : 46,
      minFontSize: 34,
      color: VIDEO_STYLE.ink,
      text: title,
    },
  ];
  labels.forEach((text, i) => {
    if (template === "comparison")
      slots.push({
        x: i % 2 === 0 ? 80 : 400,
        y: 340 + Math.floor(i / 2) * 166,
        width: 240,
        height: 140,
        fontSize: 32,
        minFontSize: 28,
        color: VIDEO_STYLE.ink,
        text,
      });
    else if (template === "steps" || template === "timeline")
      slots.push({
        x: 140,
        y: modern ? 320 + i * 84 : 315 + i * 88,
        width: 510,
        height: 78,
        fontSize: 34,
        minFontSize: 28,
        color: VIDEO_STYLE.ink,
        text,
      });
    else {
      const row = Math.min(88, 264 / Math.max(1, labels.length));
      slots.push({
        x: 70,
        y:
          (modern ? 650 : 640) +
          i * (modern ? Math.min(70, 240 / Math.max(1, labels.length)) : row),
        width: 580,
        height: modern
          ? Math.min(70, 240 / Math.max(1, labels.length)) - 4
          : row - 6,
        fontSize: 32,
        minFontSize: 28,
        color: VIDEO_STYLE.ink,
        text,
      });
    }
  });
  if (caption)
    slots.push({
      x: 80,
      y: 962,
      width: 560,
      height: 188,
      fontSize: 42,
      minFontSize: 34,
      color: VIDEO_STYLE.white,
      text: caption,
    });
  return slots.map((slot) => ({ ...slot, wholeWords: modern }));
}

export const captionBackground = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><rect x="52" y="934" width="616" height="244" rx="20" fill="${VIDEO_STYLE.ink}"/></svg>`,
);
