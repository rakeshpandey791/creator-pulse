import type { cookingFrame, CookingIngredient } from "./cooking-actions.js";

const palette = {
  ink: "#253936",
  mint: "#D5E9DF",
  white: "#FFF9EB",
  flour: "#F5D7A1",
  gold: "#E1A248",
  roast: "#9B502C",
  green: "#597546",
  leaf: "#2D694D",
  tomato: "#D45240",
  eggplant: "#594169",
  shadow: "#BDD4C9",
  wood: "#B36E40",
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const position = (from: number, to: number, t: number) =>
  from + (to - from) * t;
const group = (x: number, y: number, svg: string, scale = 1, angle = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${svg}</g>`;
const line = (d: string, stroke = palette.ink, width = 5) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const drop = (fill: string) =>
  `<path d="M0-23C-2-12-16 0-16 8a16 16 0 0 0 32 0C16 0 2-12 0-23Z" fill="${fill}"/>`;
const specks = (fill: string) =>
  [
    [-32, -3],
    [-17, 12],
    [-5, -12],
    [11, 7],
    [29, -5],
    [41, 8],
    [17, -21],
  ]
    .map(
      ([x, y], i) =>
        `<circle cx="${x}" cy="${y}" r="${4 + (i % 3)}" fill="${fill}"/>`,
    )
    .join("");

function ingredient(name: CookingIngredient, peeled = false) {
  switch (name) {
    case "eggplant":
      return `<path d="M18-34C-7-55-51-27-55 10c-4 34 32 49 61 29C33 20 53-9 18-34Z" fill="${peeled ? "#E2C5A2" : palette.eggplant}" stroke="${palette.ink}" stroke-width="3"/><path d="m14-37 16-11 8 5-8 15-18 6 4-13-13-2Z" fill="${palette.leaf}"/>${line("M-38 8q4-21 25-29", peeled ? palette.white : "#B29BC3", 6)}`;
    case "tomato":
      return `<path d="M0-27C-44-49-56 0-36 26c18 24 61 25 77-9C55-12 28-42 0-27Z" fill="${peeled ? "#F19263" : palette.tomato}" stroke="${palette.ink}" stroke-width="3"/><path d="m0-30-19 7 15 5 7 12 6-14 14-7-18-3Z" fill="${palette.leaf}"/>${line("M-33-2q1-10 9-14", "#FFB091", 5)}`;
    case "potato":
      return `<path d="M-49 4c0-23 24-41 51-36 29 4 45 20 40 43C31 44-47 45-49 4Z" fill="${peeled ? palette.flour : palette.wood}"/>${specks(palette.roast)}`;
    case "lemon":
      return `<path d="M-42 8a42 42 0 0 0 84 0Z" fill="#E9AF37" stroke="#9A7223" stroke-width="4"/>${line("M-32 9h64M0 12v24m-5-24-19 17m30-17 18 17", "#FFF2AC", 4)}`;
    case "chili":
      return `<path d="M-36 26C1 28 32 5 24-13c-7-16-29-6-36 10-9 19-12 24-24 29Z" fill="${palette.green}"/>${line("M20-14q-1-14 12-16", palette.leaf, 6)}`;
    case "ginger":
      return `<path d="M-35 6q-15-26 0-28q12-9 20 10l17 8 10-24q13-13 23 2l-6 22q27 11 8 29l-26-9-21 14q-15 8-23-6Z" fill="#D5A270" stroke="#956739" stroke-width="3"/>`;
    case "oil":
      return drop("#E7AC35");
    case "salt":
      return specks("#FAFAF1");
    case "crumbs":
      return specks(palette.roast);
  }
}

function bun(x: number, y: number, size: number, heat = 1, turn = 0) {
  return group(
    x,
    y,
    `<ellipse cy="8" rx="50" ry="27" fill="${palette.roast}" opacity=".22"/><circle cy="-7" r="45" fill="${heat > 0.5 ? palette.gold : palette.flour}" stroke="${palette.roast}" stroke-width="3"/>${line("M-29-19Q-22-35 1-36", "#FFE4AC", 6)}<g opacity="${heat}">${line("m-14 9 10-5 8 5m12-25 6 3m-12 35 5-3", "#934D2D", 4)}</g>`,
    size,
    turn,
  );
}

function bowl(surface: string, contents: string, utensil = "") {
  return `<ellipse cx="360" cy="642" rx="187" ry="24" fill="${palette.shadow}"/><path d="M176 510q19 127 184 127q163 0 184-127Z" fill="${palette.mint}" stroke="${palette.ink}" stroke-width="4"/><ellipse cx="360" cy="508" rx="184" ry="55" fill="${palette.white}" stroke="${palette.ink}" stroke-width="4"/><ellipse cx="360" cy="511" rx="160" ry="40" fill="${surface}"/>${contents}${utensil}${line("M208 560q22 36 65 47", "#F5FFF9", 6)}`;
}

function spoon(x: number, y: number, rotation: number, press = false) {
  return group(
    x,
    y,
    `<rect x="-10" y="-153" width="20" height="143" rx="10" fill="${palette.wood}"/>${
      press
        ? `<rect x="-47" y="-22" width="94" height="30" rx="13" fill="${palette.ink}"/>${line("M-30-11h60", palette.white, 4)}`
        : `<ellipse cy="-5" rx="26" ry="37" fill="${palette.wood}"/>${line("M-13-16q-6 11 1 24", palette.flour, 4)}`
    }`,
    1,
    rotation,
  );
}

function mix(items: CookingIngredient[], t: number, reduced: boolean) {
  const landed = items
    .map((item, i) =>
      group(
        200 + i * (320 / Math.max(1, items.length - 1)),
        354,
        ingredient(item),
        0.65,
      ),
    )
    .join("");
  const additions = items
    .map((item, i) => {
      const f = ease((t - 0.05 - i * (0.39 / items.length)) / 0.32);
      return group(
        position(
          200 + i * (320 / Math.max(1, items.length - 1)),
          303 + i * 23,
          f,
        ),
        position(358, 514, f),
        ingredient(item),
        0.55 - 0.18 * f,
      );
    })
    .join("");
  const stir = t >= 0.46 ? ease((t - 0.46) / 0.54) : 0;
  const spread = Array.from({ length: 11 }, (_, i) => {
    const theta = i * 2.4 + stir * Math.PI * 2.2;
    return `<circle cx="${360 + ((i % 4) + 1) * 28 * Math.cos(theta)}" cy="${510 + 27 * Math.sin(theta)}" r="${3 + (i % 4)}" fill="${i % 3 === 0 ? palette.leaf : palette.roast}" opacity="${0.44 + t * 0.38}"/>`;
  }).join("");
  return (
    landed +
    bowl(
      palette.flour,
      additions + spread,
      spoon(
        360 + Math.sin(stir * 7) * 64,
        512,
        reduced ? -24 : 36 * Math.cos(stir * 7),
      ),
    )
  );
}

function shape(action: "roll" | "fill" | "seal", t: number) {
  const board = `<ellipse cx="360" cy="620" rx="242" ry="24" fill="${palette.shadow}"/><rect x="125" y="393" width="470" height="215" rx="43" fill="#DBAA77" stroke="${palette.roast}" stroke-width="4"/>${line("M152 440q82-21 158-9m135 145q49-12 111-2", "#B77C54", 4)}`;
  const flat = (rx: number, ry: number) =>
    `<ellipse cx="360" cy="503" rx="${rx}" ry="${ry}" fill="${palette.flour}" stroke="${palette.roast}" stroke-width="3"/>`;
  const pile = (x: number, y: number, scale: number) =>
    group(
      x,
      y,
      `<ellipse rx="58" ry="22" fill="#BB783F"/>${specks("#724827")}`,
      scale,
    );
  if (action === "roll") {
    const travel = Math.sin(t * Math.PI * 2.5);
    return (
      board +
      flat(position(65, 130, t), position(36, 63, t)) +
      group(
        360,
        481 + travel * 45,
        `<path d="M-150 0H150" stroke="${palette.roast}" stroke-width="20" stroke-linecap="round"/><rect x="-105" y="-20" width="210" height="40" rx="17" fill="${palette.wood}" stroke="${palette.roast}" stroke-width="4"/>${line("M-84-9H83", "#F8BC88", 5)}`,
        1,
        -10 + travel * 8,
      )
    );
  }
  if (action === "fill") {
    const fall = ease(t / 0.8);
    return (
      board +
      flat(130, 63) +
      pile(
        position(481, 360, fall),
        position(354, 499, fall),
        position(0.7, 1, fall),
      ) +
      spoon(position(509, 434, fall), position(357, 455, fall), 47 + fall * 28)
    );
  }
  return (
    board +
    flat(position(130, 64, t), position(63, 29, t)) +
    pile(360, 493, 1 - t) +
    [-1, 1]
      .map((side) =>
        group(
          360,
          position(489, 467, t),
          `<path d="M0 34Q${side * 112 * (1 - t * 0.57)} 61 ${side * 123 * (1 - t * 0.7)} 5Q${side * 68 * (1 - t * 0.5)} ${-16 - 38 * t} ${side * 11 * (1 - t)} ${-8 - t * 42}" fill="${palette.flour}" stroke="${palette.roast}" stroke-width="4"/>`,
        ),
      )
      .join("") +
    `<g opacity="${ease((t - 0.58) / 0.3)}">${bun(360, 491, 1.16, 0)}</g>`
  );
}

function steam(t: number) {
  return [-1, 0, 1]
    .map((lane) => {
      const rise = (t * 1.8 + (lane + 1) * 0.24) % 1;
      return `<g opacity="${0.25 + Math.sin(rise * Math.PI) * 0.45}">${group(360 + lane * 99, 407 - rise * 30, line("M0 44q-16-17 0-34t0-24", "#A77653", 5))}</g>`;
    })
    .join("");
}

function heat(
  items: CookingIngredient[],
  shaped: boolean,
  t: number,
  inPot: boolean,
) {
  if (inPot) {
    const contents = items
      .map((item, i) =>
        group(
          360 + (i - (items.length - 1) / 2) * 91,
          491,
          ingredient(item),
          0.65,
        ),
      )
      .join("");
    const bubbles = [-2, -1, 0, 1, 2]
      .map((i) => {
        const phase = (t * 2 + (i + 2) * 0.27) % 1;
        return `<circle cx="${360 + i * 49}" cy="${523 - phase * 40}" r="${5 + phase * 11}" fill="none" stroke="#F4FBF5" stroke-width="3" opacity="${1 - phase * 0.7}"/>`;
      })
      .join("");
    return (
      bowl("#7DAFAD", contents + bubbles) +
      steam(t) +
      line("M173 515h-38m412 0h38", palette.ink, 15)
    );
  }
  const cooked = items.length
    ? items
        .map((name, i) => {
          const x = 245 + i * (220 / Math.max(1, items.length - 1));
          return (
            group(
              x,
              463 - 21 * Math.sin(t * Math.PI),
              ingredient(name),
              0.84,
              position(-19, 21, t),
            ) +
            `<g opacity="${0.17 + t * 0.7}">${group(x, 461, line("m-20 3 13-8m2 20 17-11m-1 19 12-8", "#583B2B", 4))}</g>`
          );
        })
        .join("")
    : shaped
      ? [-1, 0, 1]
          .map((i) =>
            bun(
              354 + i * 117,
              470 - 40 * Math.sin(t * Math.PI + i * 0.3) ** 2,
              0.82,
              t,
              t * (i + 2) * 62,
            ),
          )
          .join("")
      : group(
          355,
          461,
          `<ellipse rx="86" ry="28" fill="${palette.flour}"/>${specks(palette.roast)}`,
        );
  return `<ellipse cx="357" cy="631" rx="216" ry="24" fill="${palette.shadow}"/><rect x="176" y="588" width="370" height="38" rx="16" fill="${palette.ink}"/>${[-1, 0, 1].map((i) => group(359 + i * 101, 575, `<path d="M-22 12Q-36-9-8-33q1 13 10 17q8-6 9-16q31 25 13 44Z" fill="${palette.gold}"/>`, 0.75 + 0.2 * Math.sin(t * 8 + i))).join("")}<path d="M159 478q29 79 197 79t197-79Z" fill="${palette.ink}"/><ellipse cx="356" cy="476" rx="197" ry="58" fill="#405653" stroke="${palette.ink}" stroke-width="5"/>${line("M548 476l75-19", palette.wood, 20)}${cooked}${steam(t)}`;
}

function peel(items: CookingIngredient[], t: number) {
  const names = items.length ? items : [undefined];
  return (
    `<ellipse cx="360" cy="612" rx="210" ry="25" fill="${palette.shadow}"/><rect x="133" y="400" width="454" height="198" rx="32" fill="#D7AA81" stroke="${palette.roast}" stroke-width="4"/>` +
    names
      .map((item, i) => {
        const x = 360 + (i - (names.length - 1) / 2) * 144;
        const p = ease((t - i * 0.08) / 0.85);
        const skin =
          item === "eggplant"
            ? palette.eggplant
            : item === "tomato"
              ? palette.tomato
              : palette.wood;
        return group(
          x,
          475,
          `${item ? ingredient(item, p > 0.44) : `<ellipse rx="55" ry="42" fill="${p > 0.44 ? palette.flour : palette.green}" stroke="${palette.ink}" stroke-width="3"/>`}<g opacity="${p < 0.8 ? 1 : (1 - p) * 5}">${line(`M-32-17q${32 + p * 35} ${-20 + p * 61} ${53 + p * 45} ${17 + p * 49}`, skin, 13)}</g><g opacity="${p}">${line("M14 87q19-13 43-3", skin, 9)}</g>`,
        );
      })
      .join("")
  );
}

function mash(items: CookingIngredient[], t: number) {
  const press = Math.sin(t * Math.PI * 3) ** 2;
  const vegetables = items
    .map((name, i) =>
      group(
        360 + (i - (items.length - 1) / 2) * 84,
        491 + press * 19,
        ingredient(name, true),
        position(0.69, 0.24, t),
        i * 14,
      ),
    )
    .join("");
  const pulp = `<ellipse cx="360" cy="512" rx="${98 + 44 * t}" ry="${19 + 12 * t}" fill="#C8824A" opacity="${ease(t * 1.5)}"/>${group(360, 507, specks(palette.leaf), 1 + t)}`;
  return bowl(
    "#EDC396",
    vegetables + pulp,
    spoon(361 + Math.sin(t * 11) * 39, 471 + 35 * press, -13, true),
  );
}

function plate(shaped: boolean, side: boolean, t: number, drizzle: boolean) {
  const spread = shaped
    ? [-1, 0, 1]
        .map((i) => bun(325 + i * 91, 536 - (i === 0 ? 40 : 0), 0.89, 1))
        .join("")
    : `<ellipse cx="352" cy="531" rx="114" ry="54" fill="#C88856"/>${group(350, 532, specks(palette.leaf), 1.5)}`;
  const bowlSide = side
    ? group(
        524,
        542,
        `<ellipse rx="63" ry="29" fill="${palette.white}" stroke="${palette.ink}" stroke-width="4"/><path d="M-62 0q15 59 62 59q47 0 62-59" fill="${palette.flour}" stroke="${palette.ink}" stroke-width="4"/><ellipse cy="0" rx="53" ry="21" fill="#CB8A54"/>${specks(palette.leaf)}`,
        0.86,
      )
    : "";
  const slide = drizzle ? 0 : 46 * (1 - t);
  const pour = drizzle
    ? group(
        303 + 124 * t,
        405,
        `<path d="M-32-24h64l-10 37h-41Z" fill="${palette.gold}" stroke="${palette.roast}" stroke-width="4"/>${line("M31-17q43-8 31 19q-11 16-34 5", palette.roast, 5)}`,
        0.84,
        -27,
      ) +
      [0, 1, 2]
        .map((i) => {
          const fall = (t * 2.2 + i / 3) % 1;
          return group(
            285 + 124 * t + i * 4,
            425 + fall * 74,
            drop("#D58C22"),
            0.27 + fall * 0.08,
          );
        })
        .join("") +
      `<ellipse cx="${285 + 124 * t}" cy="507" rx="${11 + 24 * t}" ry="8" fill="#F9D170" opacity=".85"/>`
    : steam(t);
  return `<g transform="translate(${slide} 0)"><ellipse cx="360" cy="624" rx="238" ry="24" fill="${palette.shadow}"/><ellipse cx="360" cy="559" rx="238" ry="79" fill="${palette.white}" stroke="${palette.ink}" stroke-width="4"/><ellipse cx="360" cy="551" rx="211" ry="61" fill="${palette.mint}"/>${spread}${bowlSide}</g>${pour}`;
}

export function cookingIllustration(
  frame: NonNullable<ReturnType<typeof cookingFrame>>,
  reduced: boolean,
) {
  const { action, ingredients, shaped, bowlOnPlate } = frame;
  const t = ease(frame.progress);
  let artwork: string;
  switch (action) {
    case "combine":
      artwork = mix(ingredients, t, reduced);
      break;
    case "roll":
    case "fill":
    case "seal":
      artwork = shape(action, t);
      break;
    case "heat":
      artwork = heat(ingredients, shaped, t, Boolean(frame.heatInPot));
      break;
    case "peel":
      artwork = peel(ingredients, t);
      break;
    case "mash":
      artwork = mash(ingredients, t);
      break;
    case "finish":
      artwork = plate(shaped, bowlOnPlate, t, true);
      break;
    case "serve":
      artwork = plate(shaped, bowlOnPlate, t, false);
      break;
  }
  return `<g data-cooking-action="${action}">${artwork}</g>`;
}
