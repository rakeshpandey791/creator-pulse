const P = {
  ink: "#203C43",
  orange: "#CE7923",
  cream: "#FBE5C9",
  mint: "#E0ECE5",
  white: "#FFFDF9",
  line: "#D8DDD6",
  green: "#6A8151",
  brown: "#94542E",
};
const ease = (n: number) => 1 - (1 - Math.max(0, Math.min(1, n))) ** 3;
function steam(t: number, reduced: boolean, x: number) {
  const q = reduced ? 0 : (t % 3) / 3;
  return `<path d="M${x} 417q-17-24 0-48m65 48q-17-24 0-48m65 48q-17-24 0-48" fill="none" stroke="${P.ink}" stroke-width="4" stroke-linecap="round" opacity="${reduced ? 0.35 : 0.15 + 0.3 * Math.sin(q * Math.PI)}" transform="translate(0 ${-q * 22})"/>`;
}
function litti(t: number, reduced: boolean) {
  return `<ellipse cx="361" cy="631" rx="246" ry="35" fill="${P.line}" opacity=".6"/><ellipse cx="360" cy="559" rx="245" ry="98" fill="${P.white}" stroke="${P.ink}" stroke-width="3"/><ellipse cx="360" cy="559" rx="211" ry="75" fill="${P.mint}"/>${[0, 1, 2].map((i) => `<g opacity="${reduced ? 1 : ease((t - i * 0.25) / 0.7)}" transform="translate(0 ${reduced ? 0 : -35 * (1 - ease((t - i * 0.25) / 0.7))})"><circle cx="${226 + i * 108}" cy="${i === 1 ? 508 : 547}" r="49" fill="${P.orange}"/><path d="M${200 + i * 108} ${i === 1 ? 480 : 519}q16-13 34-3" fill="none" stroke="${P.cream}" stroke-width="7" stroke-linecap="round"/><path d="m${211 + i * 108} ${i === 1 ? 526 : 565} 11-7 11 6m-12-32 9 7" stroke="${P.brown}" stroke-width="4" fill="none" stroke-linecap="round"/></g>`).join("")}<g transform="translate(518 528)"><ellipse rx="58" ry="27" fill="${P.white}" stroke="${P.ink}" stroke-width="3"/><path d="M-57 0q8 76 57 76q49 0 57-76" fill="${P.cream}" stroke="${P.ink}" stroke-width="3"/><ellipse cy="-1" rx="48" ry="20" fill="${P.orange}"/><path d="m-21-2 17 7 18-13 13 6" stroke="${P.green}" stroke-width="6" stroke-linecap="round" fill="none"/></g>${steam(t, reduced, 227)}`;
}
function prep(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease(t / 1.2),
    turn = reduced ? -18 : -18 + Math.sin(t * 1.2) * 14;
  return `<ellipse cx="345" cy="649" rx="226" ry="28" fill="${P.line}" opacity=".5"/><g transform="rotate(${turn} 362 461)"><rect x="348" y="291" width="29" height="238" rx="14" fill="${P.brown}"/><ellipse cx="362" cy="526" rx="37" ry="54" fill="${P.orange}"/></g><ellipse cx="345" cy="479" rx="207" ry="65" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/><path d="M139 479q22 173 206 173q184 0 206-173" fill="${P.mint}" stroke="${P.ink}" stroke-width="4"/><ellipse cx="345" cy="479" rx="176" ry="43" fill="${P.cream}"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${270 + i * 34}" cy="${472 + (i % 2) * 10}" r="5" fill="${P.brown}" opacity="${q}"/>`).join("")}<g opacity="${q}"><path d="M109 382q-9-58 41-84q38 49 0 84" fill="${P.cream}" stroke="${P.orange}" stroke-width="3"/><path d="M150 382v-74m0 17-20-11m20 29-23-9m23 25 20-11" stroke="${P.orange}" stroke-width="3" fill="none"/></g>`;
}
function cooking(t: number, reduced: boolean) {
  return `<ellipse cx="358" cy="649" rx="240" ry="24" fill="${P.line}"/><rect x="185" y="591" width="355" height="38" rx="12" fill="${P.ink}"/><path d="M255 580q-23-40 0-64q5 25 20 30q9-19 14-25q32 38 4 59Z" fill="${P.orange}" opacity="${reduced ? 0.8 : 0.65 + Math.sin(t * 3) * 0.15}"/><path d="M420 580q-23-40 0-64q5 25 20 30q9-19 14-25q32 38 4 59Z" fill="${P.orange}" opacity="${reduced ? 0.8 : 0.7 + Math.sin(t * 3 + 0.5) * 0.15}"/><ellipse cx="347" cy="477" rx="207" ry="64" fill="${P.ink}"/><path d="M140 477q18 89 207 89q189 0 207-89" fill="${P.ink}"/><path d="M540 473h103" stroke="${P.brown}" stroke-width="22" stroke-linecap="round"/><ellipse cx="347" cy="475" rx="179" ry="41" fill="${P.cream}"/>${[0, 1, 2].map((i) => `<circle cx="${240 + i * 106}" cy="${471 + (i % 2) * 9}" r="27" fill="${P.orange}"/>`).join("")}${steam(t, reduced, 222)}`;
}
function ticket(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease((t % 3.5) / 1.4);
  return `<rect x="127" y="447" width="466" height="180" rx="25" fill="${P.mint}" stroke="${P.ink}" stroke-width="4"/><rect x="169" y="465" width="90" height="30" rx="9" fill="${P.ink}"/><path d="M467 478h75m-75 18h75" stroke="${P.orange}" stroke-width="5" stroke-linecap="round"/><path d="M360 455v163" stroke="${P.white}" stroke-width="12"/><g transform="translate(${65 * q} ${-28 * q}) rotate(${8 - 8 * q} 342 393)"><rect x="260" y="301" width="170" height="207" rx="20" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/>${[0, 1, 2, 3].map((i) => `<rect x="${285 + (i % 2) * 57}" y="${327 + Math.floor(i / 2) * 57}" width="41" height="41" fill="${P.ink}"/>`).join("")}<path d="M285 462h117" stroke="${P.orange}" stroke-width="6"/></g><path d="M162 430h100" stroke="${P.orange}" stroke-width="4" stroke-dasharray="8 7" opacity="${reduced ? 1 : Math.sin(q * Math.PI)}"/>`;
}
function meeting(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease(t / 0.8);
  return `<rect x="200" y="307" width="321" height="228" rx="24" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/><path d="M237 351h235m-235 39h184m-184 39h210" stroke="${P.line}" stroke-width="7" stroke-linecap="round"/><g opacity="${q}"><path d="m389 471 21 21 38-43" stroke="${P.orange}" stroke-width="7" fill="none" stroke-linecap="round"/></g><ellipse cx="360" cy="611" rx="248" ry="38" fill="${P.mint}" stroke="${P.ink}" stroke-width="3"/>${[0, 1, 2].map((i) => `<g opacity="${reduced ? 1 : ease((t - i * 0.2) / 0.65)}"><circle cx="${190 + i * 170}" cy="${i === 1 ? 537 : 568}" r="27" fill="${i === 1 ? P.orange : P.ink}"/><path d="M${153 + i * 170} ${i === 1 ? 591 : 622}q0-35 37-35q37 0 37 35" fill="${i === 1 ? P.cream : P.white}" stroke="${P.ink}" stroke-width="3"/></g>`).join("")}`;
}
/** Return a purpose-specific variant only where the approved words support it. */
export function semanticIllustration(
  asset: string,
  source: string,
  context: string,
  t: number,
  reduced: boolean,
): string | null {
  if (asset === "food" || asset === "ingredients") {
    if (/ingredients?|dough|flour|sattu|सत्तू|आटा|सामग्री/iu.test(source))
      return prep(t, reduced);
    if (/cook|bake|roast|grill|पका|भून|सेंक/iu.test(source))
      return cooking(t, reduced);
    if (/litti|chokha|लिट्टी|चोखा/iu.test(context)) return litti(t, reduced);
  }
  if (
    asset === "transport" &&
    /ticket|QR|card|gate|टिकट|कार्ड|प्रवेश/iu.test(source)
  )
    return ticket(t, reduced);
  if (asset === "calendar" && /meeting|बैठक/iu.test(source))
    return meeting(t, reduced);
  return null;
}
