import type { VideoCaption, VideoScene } from "@creator-pulse/contracts";

const foodContext =
  /\b(?:recipe|litti|chokha|kitchen|ingredients?|cook(?:ing)?|dish|dough|sattu|flour|vegetables?|toma(?:to|toes)|eggplants?|potato(?:es)?|ghee|beans?|lentils?|chickpeas?)\b|लिट्टी|चोखा|सत्तू|आटा|रेसिपी|सब्ज़ी|सब्जी|बैंगन|टमाटर|आलू|घी|भोजन|सामग्री|दाल|चना/iu;

const actions = {
  combine:
    /\b(?:mix|stir|whisk|combine|blend)\b|मिलाएँ|मिलाएं|मिलाओ|मिला दें|मिश्रण करें|फेंट|\bmila(?:o|yein|yen|ye)?\b/giu,
  roll: /\b(?:roll out|roll (?:the )?dough|flatten|press flat)\b|बेलें|बेलिए|बेल कर|बेलकर|चपटा करें|\bbelo\b/giu,
  fill: /\b(?:stuff|fill)\b|भरें|भरिए|भरकर|भर दें|\b(?:bharo|bharein)\b/giu,
  seal: /\b(?:seal|pinch closed|fold over)\b|बंद करें|बंद कर दें|बन्द करें|किनारे जोड़|\b(?:band|seal) kar(?:o|ein)?\b/giu,
  heat: /\b(?:roast|grill|toast|bake|char|fry|boil|simmer|steam)\b|भूनें|भूनिए|भूनकर|भून लें|सेंक|उबाल|तलें|\b(?:bhuno|bhunein|seko|ubaalo)\b/giu,
  peel: /\b(?:peel|remove the skin)\b|छिलक[ाे]\s*(?:उतार|हटा)|छील|\bchilka (?:utaar|hata)/giu,
  mash: /\b(?:mash|crush|squash)\b|मसल|कुचल|मैश|\b(?:maslo|kuchlo)\b/giu,
  finish:
    /\b(?:brush|drizzle|pour|dip)\b|(?:घी|तेल)[^।.!?,]{0,24}(?:लगाएँ|लगाएं|डालें|में डुबोएँ)|\b(?:ghee|tel) (?:lagao|daalo)\b/giu,
  serve: /\b(?:serve|plate up)\b|परोस|\b(?:paroso|parosein)\b/giu,
};

export type CookingAction = keyof typeof actions;
export type CookingIngredient =
  | "eggplant"
  | "tomato"
  | "potato"
  | "lemon"
  | "chili"
  | "ginger"
  | "oil"
  | "salt"
  | "crumbs";

const ingredients: Record<CookingIngredient, RegExp> = {
  eggplant: /\b(?:eggplants?|aubergines?|brinjals?|baingan)\b|बैंगन/iu,
  tomato: /\btoma(?:to|toes|tar)\b|टमाटर/iu,
  potato: /\b(?:potato(?:es)?|aloo)\b|आलू/iu,
  lemon: /\b(?:lemons?|limes?|nimbu)\b|नींबू|नीबू/iu,
  chili: /\b(?:chill?i(?:es)?|mirch)\b|मिर्च/iu,
  ginger: /\b(?:ginger|adrak)\b|अदरक/iu,
  oil: /\b(?:oil|ghee|butter|tel)\b|तेल|घी|मक्खन/iu,
  salt: /\b(?:salt|namak)\b|नमक/iu,
  crumbs: /\b(?:sattu|flour|spices?|masala)\b|सत्तू|आटा|मसाल/iu,
};
const ingredientNames = Object.keys(ingredients) as CookingIngredient[];
const actionNames = Object.keys(actions) as CookingAction[];
const solidIngredients = new Set<CookingIngredient>([
  "eggplant",
  "tomato",
  "potato",
]);
const namedDish = /\b(?:litti|chokha)\b|लिट्टी|चोखा/iu;
const shapedFood = /\b(?:litti|dough|buns?|dumplings?|rolls?)\b|लिट्टी|आटा/iu;

interface Cue {
  action: CookingAction;
  index: number;
  ingredients: CookingIngredient[];
  shaped: boolean;
  bowlOnPlate: boolean;
  heatInPot?: boolean;
}

function cues(source: string, context: string): Cue[] {
  if (!foodContext.test(source) && !foodContext.test(context)) return [];
  const matches = actionNames
    .flatMap((action) =>
      Array.from(source.matchAll(actions[action]), (match) => ({
        action,
        index: match.index,
        verb: match[0],
      })),
    )
    .sort((a, b) => a.index - b.index);
  const local = ingredientNames.filter((name) =>
    ingredients[name].test(source),
  );
  const solid = local.filter((name) => solidIngredients.has(name));
  const dish = namedDish.test(source);
  if (!matches.length)
    return dish
      ? [
          {
            action: "serve",
            index: 0,
            ingredients: [],
            shaped: true,
            bowlOnPlate: true,
          },
        ]
      : [];
  return matches.map(({ action, index, verb }) => {
    const vegetableAction =
      action === "heat" || action === "peel" || action === "mash";
    return {
      action,
      index,
      heatInPot:
        action === "heat" && /boil|simmer|steam|उबाल|ubaalo/iu.test(verb),
      ingredients: vegetableAction ? solid : local,
      shaped:
        shapedFood.test(source) ||
        (!solid.length &&
          shapedFood.test(context) &&
          (action === "serve" || action === "finish")),
      bowlOnPlate:
        dish ||
        ((action === "serve" || action === "finish") &&
          namedDish.test(context)),
    };
  });
}

const plans = new Map<string, Cue[]>();
function plan(source: string, context: string) {
  const key = JSON.stringify([source, context]);
  const existing = plans.get(key);
  if (existing) return existing;
  const result = cues(source, context);
  if (plans.size >= 72) plans.delete(plans.keys().next().value!);
  plans.set(key, result);
  return result;
}

export function hasCookingActions(source: string, context: string) {
  return plan(source, context).length > 0;
}

export function cookingFrame(
  source: string,
  context: string,
  scene: VideoScene,
  time: number,
  caption: VideoCaption | undefined,
  reduced: boolean,
) {
  let steps = plan(source, context);
  let start = scene.start;
  let end = scene.end;
  if (caption) {
    const spoken = plan(caption.text, context);
    if (
      spoken.length &&
      steps.some((item) => spoken.some((cue) => cue.action === item.action))
    ) {
      steps = spoken.map((cue) => {
        const related = steps.find((item) => item.action === cue.action);
        return {
          ...cue,
          ingredients: cue.ingredients.length
            ? cue.ingredients
            : (related?.ingredients ?? []),
          shaped: cue.shaped || Boolean(related?.shaped),
          bowlOnPlate: cue.bowlOnPlate || Boolean(related?.bowlOnPlate),
        };
      });
      start = Math.max(start, caption.start);
      end = Math.min(end, caption.end);
    }
  }
  if (!steps.length) return undefined;
  const length = Math.max(end - start, 0.001);
  // Captions provide phrase boundaries. Within one phrase, derive approximate
  // verb cues from their positions and leave room to show the last action.
  const lastIndex = steps.at(-1)!.index;
  const offsets = steps.map((cue, i) =>
    i === 0 ? 0 : (cue.index / Math.max(1, lastIndex)) * 0.72 * length,
  );
  const elapsed = Math.max(0, time - start);
  let index = offsets.length - 1;
  while (offsets[index]! > elapsed) index--;
  const progress = Math.min(
    1,
    (elapsed - offsets[index]!) /
      Math.max(0.001, (offsets[index + 1] ?? length) - offsets[index]!),
  );
  return { ...steps[index]!, progress: reduced ? 1 : progress };
}
