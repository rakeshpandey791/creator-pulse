/** A real, bounded teaching dataset, explicitly labelled as a demo, not a benchmark. */
export const SEARCH_DEMO = {
  values: Array.from({ length: 16 }, (_, i) => (i + 1) * 2),
  target: 26,
};
export function searchDemo(progress: number) {
  const target = SEARCH_DEMO.values.indexOf(SEARCH_DEMO.target);
  const probes: { index: number; low: number; high: number }[] = [];
  let low = 0,
    high = SEARCH_DEMO.values.length - 1;
  while (low <= high) {
    const index = Math.floor((low + high) / 2);
    probes.push({ index, low, high });
    if (index === target) break;
    if (index < target) low = index + 1;
    else high = index - 1;
  }
  const step = Math.max(
    0,
    Math.floor(Math.max(0, Math.min(1, progress)) * (target + 1)),
  );
  return {
    linear: Math.min(target, step),
    binary: probes[Math.min(probes.length - 1, step)]!,
    linearFound: step >= target,
    binaryFound: step >= probes.length - 1,
    probes,
  };
}
const C = {
  ink: "#203C43",
  orange: "#CE7923",
  cream: "#FBE5C9",
  mint: "#E0ECE5",
  white: "#FFFDF9",
  line: "#D8DDD6",
};
export function searchIllustration(
  progress: number,
  reduced: boolean,
  focus: "linear" | "binary" | "both" = "both",
) {
  const phase = reduced ? 1 : Math.max(0, Math.min(1, progress));
  const state = searchDemo(phase);
  let svg = "";
  for (const side of [0, 1]) {
    const x = side ? 370 : 64;
    const current = side ? state.binary.index : state.linear;
    const emphasized =
      focus === "both" || focus === (side ? "binary" : "linear");
    const found = side ? state.binaryFound : state.linearFound;
    svg += `<rect x="${x}" y="316" width="286" height="367" rx="22" fill="${C.white}" stroke="${emphasized ? C.orange : found ? C.ink : C.line}" stroke-width="${emphasized ? 3 : 2}"/>`;
    SEARCH_DEMO.values.forEach((_, i) => {
      const cx = x + 17 + (i % 4) * 64,
        cy = 414 + Math.floor(i / 4) * 56;
      const discarded = side
        ? i < state.binary.low || i > state.binary.high
        : i < current;
      const selected = i === current;
      svg += `<rect x="${cx}" y="${cy}" width="58" height="44" rx="9" fill="${selected ? (found ? C.mint : C.cream) : discarded ? "#E7E8E2" : C.white}" stroke="${selected ? (found ? C.ink : C.orange) : C.line}" stroke-width="${selected ? 3 : 1.5}"/>`;
      if (discarded && side)
        svg += `<path d="m${cx + 6} ${cy + 7} 46 30" stroke="${C.line}" stroke-width="2"/>`;
    });
    const cx = x + 46 + (current % 4) * 64,
      cy = 405 + Math.floor(current / 4) * 56;
    svg += `<path d="m${cx - 7} ${cy - 8} 7 8 7-8" fill="none" stroke="${C.orange}" stroke-width="3" stroke-linecap="round"/>`;
    if (found)
      svg += `<circle cx="${x + 245}" cy="655" r="13" fill="${C.mint}"/><path d="m${x + 238} 655 5 5 10-12" stroke="${C.ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    // The two lanes show the actual inspected indexes. No fabricated timings or speed multipliers.
    for (let i = 0; i < 13; i++)
      svg += `<rect x="${x + 17 + i * 15}" y="648" width="9" height="13" rx="3" fill="${i < (side ? Math.min(state.probes.length, Math.max(1, Math.floor(phase * 13) + 1)) : current + 1) ? C.orange : C.line}"/>`;
  }
  return svg;
}
