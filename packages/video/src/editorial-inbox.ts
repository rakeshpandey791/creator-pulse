/** Trusted illustration geometry. Script text selects a scene; it is never inserted into SVG. */
const P = {
  ink: "#203C43",
  teal: "#285B61",
  orange: "#CE7923",
  cream: "#FBE5C9",
  mint: "#E0ECE5",
  white: "#FFFDF9",
  line: "#D8DDD6",
  shadow: "#24474B",
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;
export type InboxScene =
  "overload" | "sort" | "focus" | "action" | "clear" | "challenge";
export function inboxScene(
  source: string,
  index: number,
  total: number,
): InboxScene {
  if (index === total - 1 && index > 1)
    return /first five|first 5|पहले पांच|पहले पाँच/iu.test(source)
      ? "challenge"
      : "clear";
  if (/either|reply.*archive|archive.*schedule|जवाब.*संग्रह/iu.test(source))
    return "action";
  if (/clear head|mental buffer|clarity|empty|साफ|स्पष्ट/iu.test(source))
    return "clear";
  if (
    index > 0 &&
    /triage|system|workflow|choice|प्रणाली/iu.test(source) &&
    !/open your|sender|subject/iu.test(source)
  )
    return "sort";
  if (/open|sender|subject|खोल|भेजने/iu.test(source)) return "focus";
  if (/overload|heavy|full inbox|too many|भारी/iu.test(source) || index === 0)
    return "overload";
  return index % 2 ? "sort" : "focus";
}
function envelope(x: number, y: number, s = 1, fill = P.white) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><rect width="156" height="102" rx="16" fill="${fill}" stroke="${P.ink}" stroke-width="3"/><path d="m5 13 73 51 73-51M7 92l44-36m98 36-44-36" fill="none" stroke="${P.ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function card(x: number, y: number, w: number, h: number, fill = P.white) {
  return `<rect x="${x + 3}" y="${y + 9}" width="${w}" height="${h}" rx="22" fill="${P.shadow}" opacity=".07"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${fill}" stroke="${P.line}" stroke-width="2"/>`;
}
function reply(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M64 18 20 52l44 34V63h23q34 0 39 30V71q0-37-39-37H64Z" fill="${P.cream}" stroke="${P.orange}" stroke-width="4" stroke-linejoin="round"/></g>`;
}
function archive(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="12" y="28" width="120" height="89" rx="12" fill="${P.cream}" stroke="${P.orange}" stroke-width="4"/><rect x="2" y="17" width="140" height="29" rx="8" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/><path d="M56 72h32" stroke="${P.ink}" stroke-width="6" stroke-linecap="round"/></g>`;
}
function calendar(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><rect width="133" height="125" rx="17" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/><path d="M0 37h133M32-9v24m70-24v24" stroke="${P.orange}" stroke-width="6" stroke-linecap="round"/>${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<rect x="${23 + c * 33}" y="${55 + r * 22}" width="15" height="12" rx="3" fill="${r === 1 && c === 1 ? P.orange : P.mint}"/>`)).join("")}</g>`;
}
function tick(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><circle r="53" fill="${P.mint}" stroke="${P.teal}" stroke-width="3"/><path d="m-24 0 16 16 34-38" fill="none" stroke="${P.teal}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function laptop(t: number, rows = 3) {
  return `<g><path d="M150 341q0-22 22-22h376q22 0 22 22v253H150Z" fill="${P.ink}"/><rect x="163" y="334" width="394" height="247" rx="11" fill="${P.white}"/><path d="M163 376h394" stroke="${P.line}" stroke-width="2"/><circle cx="184" cy="355" r="5" fill="${P.orange}"/><path d="M205 355h142" stroke="${P.teal}" stroke-width="6" stroke-linecap="round"/>${Array.from({ length: rows }, (_, i) => `<g opacity="${ease(t - i * 0.15)}"><rect x="184" y="${394 + i * 53}" width="350" height="40" rx="8" fill="${i === 0 ? P.cream : P.mint}"/><path d="M210 ${411 + i * 53}h178m-178 10h250" stroke="${i === 0 ? P.orange : P.teal}" stroke-width="4" stroke-linecap="round" opacity=".6"/></g>`).join("")}<path d="m150 594-49 37q0 13 24 13h470q24 0 24-13l-49-37Z" fill="${P.mint}" stroke="${P.ink}" stroke-width="3"/><path d="M299 611h122" stroke="${P.teal}" stroke-width="5" stroke-linecap="round"/></g>`;
}
function overload(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease(t / 1.6),
    loop = reduced ? 0 : Math.sin(t * 1.1);
  return `${laptop(reduced ? 3 : t)}<g transform="translate(${12 * loop} ${-8 * loop}) rotate(-10 180 440)">${card(72, 389, 237, 97, P.cream)}${envelope(91, 410, 0.48)}<path d="M187 423h93m-93 19h73m-73 18h85" stroke="${P.orange}" stroke-width="5" stroke-linecap="round"/></g><g transform="translate(${-10 * loop} ${10 * loop}) rotate(9 530 470)">${card(412, 468, 230, 99)}${envelope(433, 488, 0.43)}<path d="M520 501h95m-95 20h78m-78 19h89" stroke="${P.teal}" stroke-width="5" stroke-linecap="round"/></g><g opacity="${q}" transform="translate(0 ${-24 * (1 - q)})">${envelope(448, 268, 0.65, P.cream)}${envelope(72, 297, 0.55)}<path d="M109 278v-19m-21 32-18-10m534 158 18-8m-28-9v-18" stroke="${P.orange}" stroke-width="4" stroke-linecap="round"/></g>`;
}
function sorting(t: number, reduced: boolean, active: number) {
  const q = reduced ? 1 : ease(t / 1.2),
    cycle = reduced ? 1 : (t % 4) / 4;
  const centers = [156, 360, 564];
  const destination = centers[active % 3] ?? 360;
  return `<ellipse cx="360" cy="630" rx="263" ry="55" fill="${P.mint}" opacity=".45"/><path d="M360 417v49M360 466Q156 466 156 540M360 466v74M360 466Q564 466 564 540" fill="none" stroke="${P.line}" stroke-width="7" stroke-linecap="round"/><path d="M360 417v49Q${destination} 466 ${destination} 540" fill="none" stroke="${P.orange}" stroke-width="5" stroke-linecap="round" stroke-dasharray="18 11" stroke-dashoffset="${reduced ? 0 : -t * 30}"/>${envelope(282, 306, 0.99)}<g transform="translate(0 ${q * 38})">${centers.map((x, i) => `<g opacity="${reduced ? 1 : ease((t - i * 0.2) / 0.65)}">${card(x - 84, 501, 168, 155, i === active ? P.cream : P.white)}${i === 0 ? reply(x - 59, 521, 0.85) : i === 1 ? archive(x - 59, 515, 0.83) : calendar(x - 55, 516, 0.82)}</g>`).join("")}</g><g opacity="${Math.sin(cycle * Math.PI)}">${envelope(332 + (destination - 360) * cycle, 405 + cycle * 117, 0.35, P.cream)}</g>`;
}
function focus(t: number, reduced: boolean, active: number) {
  const y = active === 2 ? 483 : active === 1 ? 431 : 391,
    q = reduced ? 1 : ease(t / 0.8);
  return `${card(79, 310, 562, 365)}<rect x="80" y="311" width="560" height="54" rx="22" fill="${P.ink}"/><circle cx="108" cy="337" r="5" fill="${P.orange}"/><path d="M135 337h164" stroke="${P.white}" stroke-width="7" stroke-linecap="round" opacity=".8"/><circle cx="132" cy="407" r="26" fill="${P.mint}"/><path d="M182 392h180m-180 22h280M115 458h427M115 491h360M115 523h432M115 555h303" stroke="${P.line}" stroke-width="8" stroke-linecap="round"/><rect x="102" y="${y - 21}" width="476" height="62" rx="14" fill="${P.cream}" fill-opacity=".7" stroke="${P.orange}" stroke-width="3" stroke-dasharray="${q * 1000} 1000"/><path d="M184 ${y}h${240 * q}" stroke="${P.teal}" stroke-width="8" stroke-linecap="round"/><g transform="translate(${526 - 35 * q} ${y + 22})"><path d="m0 0 6 46 13-17 20-8Z" fill="${P.ink}" stroke="${P.white}" stroke-width="3"/></g>`;
}
function action(t: number, reduced: boolean, active: number) {
  const q = reduced ? 1 : ease(t / 0.7),
    pulse = reduced ? 1 : ease((t % 3) / 1.2);
  if (active === 0)
    return `<path d="M188 447Q360 331 516 479" fill="none" stroke="${P.line}" stroke-width="5" stroke-dasharray="11 11"/><g transform="translate(${-35 * (1 - q)} 0)">${card(83, 326, 362, 128)}<path d="m112 453-18 28 70-28" fill="${P.white}" stroke="${P.line}" stroke-width="2"/><circle cx="122" cy="370" r="19" fill="${P.mint}"/><path d="M165 364h216m-216 25h165m-165 25h191" stroke="${P.teal}" stroke-width="6" stroke-linecap="round"/></g><g transform="translate(${35 * (1 - q)} 0)">${card(275, 491, 362, 128, P.cream)}<path d="m606 618 18 28-70-28" fill="${P.cream}" stroke="${P.line}" stroke-width="2"/><path d="M306 527h256m-256 26h204m-204 26h232" stroke="${P.orange}" stroke-width="6" stroke-linecap="round"/></g>${reply(94, 524, 1.15)}`;
  if (active === 1)
    return `<ellipse cx="360" cy="648" rx="230" ry="29" fill="${P.mint}"/>${envelope(266, 314 + 126 * pulse, 1.2)}<path d="M157 472h157l29 32h223v139H157Z" fill="${P.cream}" stroke="${P.orange}" stroke-width="4"/><path d="M157 506h409v137H157Z" fill="${P.white}" stroke="${P.ink}" stroke-width="4"/><path d="M318 556h87" stroke="${P.orange}" stroke-width="8" stroke-linecap="round"/><path d="M360 366v59m-17-17 17 17 17-17" stroke="${P.teal}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `${calendar(137, 316, 2.35)}<g transform="translate(${24 * (1 - q)} ${20 * (1 - q)})"><circle cx="495" cy="564" r="101" fill="${P.cream}" stroke="${P.orange}" stroke-width="4"/><path d="M495 507v57l${reduced ? 44 : Math.cos(t * 0.25) * 44} ${reduced ? 0 : Math.sin(t * 0.25) * 44}" fill="none" stroke="${P.ink}" stroke-width="7" stroke-linecap="round"/><circle cx="495" cy="564" r="7" fill="${P.ink}"/></g>`;
}
function clear(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease(t / 1.4);
  return `<ellipse cx="360" cy="655" rx="240" ry="25" fill="${P.mint}" opacity=".5"/>${laptop(0, 0)}<g opacity="${1 - q}" transform="translate(0 ${-30 * q})">${envelope(280, 405, 1.05)}</g><g opacity="${q}" transform="translate(360 467) scale(${0.75 + 0.25 * q})">${tick(0, 0, 1.35)}</g><path d="M270 552h180" stroke="${P.line}" stroke-width="6" stroke-linecap="round"/><g opacity="${q}"><path d="M242 322l-15-19m248 24 15-19m-131-4v-24" stroke="${P.orange}" stroke-width="5" stroke-linecap="round"/></g>`;
}
function challenge(t: number, reduced: boolean) {
  const q = reduced ? 1 : ease(t / 1.2);
  return `<path d="M102 457h516" stroke="${P.line}" stroke-width="3" stroke-dasharray="8 12"/>${[0, 1, 2, 3, 4].map((i) => `<g opacity="${reduced ? 1 : ease((t - i * 0.22) / 0.6)}" transform="translate(0 ${reduced ? 0 : 16 * Math.sin(Math.min(1, Math.max(0, (t - i * 0.22) / 1.6)) * Math.PI)})">${envelope(83 + i * 110, 351, 0.68, i === (reduced ? 4 : Math.min(4, Math.floor(t))) ? P.cream : P.white)}</g>`).join("")}<g transform="translate(0 ${20 * (1 - q)})" opacity="${q}"><circle cx="360" cy="568" r="105" fill="${P.cream}" stroke="${P.orange}" stroke-width="4"/><path d="M360 493v75l${reduced ? 49 : Math.cos(t * 0.45) * 49} ${reduced ? 0 : Math.sin(t * 0.45) * 49}" stroke="${P.ink}" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="360" cy="568" r="7" fill="${P.ink}"/><path d="M343 446h34m-17-18v18" stroke="${P.ink}" stroke-width="7" stroke-linecap="round"/></g>`;
}
export function inboxIllustration(
  kind: InboxScene,
  time: number,
  reduced: boolean,
  active: number,
) {
  const t = Math.max(0, time);
  if (kind === "overload") return overload(t, reduced);
  if (kind === "sort") return sorting(t, reduced, active);
  if (kind === "focus") return focus(t, reduced, active);
  if (kind === "action") return action(t, reduced, active);
  if (kind === "challenge") return challenge(t, reduced);
  return clear(t, reduced);
}
