import {
  storyboardAssets,
  type Storyboard,
  type StoryboardAsset,
} from "./storyboard.js";
const subjects: StoryboardAsset[] = [
  "search",
  "inbox",
  "transport",
  "monkey",
  "food",
  "calendar",
  "phone",
  "notebook",
  "ingredients",
  "savings",
];
const binarySearchName =
  /\bbinary\s+(?:search|loop)\b|बाइनरी\s*सर्च|द्विआधारी\s*खोज/iu;
const sortedSequence =
  /\bsorted (?:array|list|sequence)\b|(?:क्रमबद्ध|सॉर्टेड)\s*(?:ऐरे|सूची)/iu;
const midpoint =
  /\b(?:mid(?:dle)?(?:point)? index|middle value|left\s*\+\s*right)\b|मध्य\s*(?:सूचकांक|मान)|मिडपॉइंट/iu;
const binaryAction =
  /\b(?:search space|(?:left|right) (?:pointer|bound)|(?:shrink|halve) the (?:range|search space)|find a (?:target|number)|searching for (?:the |a )?number|(?:search|loop) while|divide(?:d)? by (?:2|two))\b|खोज\s*का\s*दायरा|बाय[ाें]+\s*सीमा|दाय[ाें]+\s*सीमा/iu;
const checkMiddle = /\bcheck the (?:new )?middle(?: number| value)?\b/iu;
const halveList = /\b(?:cut|split) the (?:list|array|range) in half\b/iu;

export function isBinarySearchTopic(source: string) {
  return (
    binarySearchName.test(source) ||
    (checkMiddle.test(source) && halveList.test(source)) ||
    (sortedSequence.test(source) &&
      midpoint.test(source) &&
      /\b(?:find|target|search)\b|लक्ष्य|खोज/iu.test(source))
  );
}

export function isBinarySearchScene(source: string, context: string) {
  return (
    binarySearchName.test(source) ||
    (isBinarySearchTopic(context) &&
      (sortedSequence.test(source) ||
        midpoint.test(source) ||
        checkMiddle.test(source) ||
        halveList.test(source) ||
        binaryAction.test(source)))
  );
}

/** Source quotes, not generated claims. Neutral keyword cards cover topics outside the object library. */
export function editorialLabels(source: string): string[] {
  const algorithmLabels =
    source.match(
      /\b(?:linear|binary)\s+(?:search|loop)\b|लीनियर\s*सर्च|लिनियर\s*सर्च|बाइनरी\s*सर्च|द्विआधारी\s*खोज|\b[0-9]+\s+million\b|[0-9]+\s+लाख|एल्गोरिदम|इफिशिएंसी|ऐरे|एलिमेंट|कोडिंग|डेटा\s*स्ट्रक्चर/giu,
    ) ?? [];
  if (algorithmLabels.length) {
    const methods = algorithmLabels.filter((x) =>
      /linear|binary|सर्च|खोज/iu.test(x),
    );
    return [...new Set([...methods, ...algorithmLabels])].slice(0, 3);
  }
  const actions =
    source.match(
      /\breply\b|\barchive\b|\bschedule\b|\bprepare\b|\bcook\b|\bserve\b|\bsave\b|\bspend\b|जवाब|संग्रह|तैयार|पकाएं|परोसें|बचत|खर्च/giu,
    ) ?? [];
  if (actions.length >= 2) return [...new Set(actions)].slice(0, 3);
  const subjects =
    source.match(
      /\bbrain overload\b|\bcognitive overload\b|\bmental buffer\b|\bclear head\b|\bfull inbox\b|\binbox\b|\be-?mails?\b|\bsubject\b|\bsender\b|\b[0-9]+ seconds\b|\blitti\b|\bchokha\b|\bsattu\b|\bingredients?\b|\bmeal\b|\bnotebook\b|\bbudget\b|\bincome\b|\bexpenses?\b|\bmetro\b|\bticket\b|\bplatform\b|\bcalendar\b|\bmeeting\b|लिट्टी|चोखा|सत्तू|सामग्री|मेट्रो|टिकट|कॉपी|बचत|बजट|ईमेल|बैठक/giu,
    ) ?? [];
  if (subjects.length)
    return subjects
      .filter(
        (value, i, all) =>
          !all.some(
            (other, j) =>
              j !== i &&
              other.toLocaleLowerCase().includes(value.toLocaleLowerCase()) &&
              (other.length > value.length || j < i),
          ),
      )
      .slice(0, 3);
  const stop =
    /^(this|that|with|from|have|your|they|them|then|than|here|there|what|when|which|into|just|will|would|could|should|about|also|everyone|these|those|before|after|either|their|without|while|being|start|make|doing|using|लिए|अपने|आपको|इससे|उसके|करने|करें|करना|हैं|क्या|आपने|कभी|सोचा|कितना|बहुत|करके|वाले|वाला|होता|सकता|जाता|दोनों|ऐसे|साथ|इसके|इसकी|अपने|हमें|इस|कि|तक|तो|थे|एक|और|आप|यह|में|से|की|का|को|पर)$/iu;
  const words = [
    ...new Intl.Segmenter(undefined, { granularity: "word" }).segment(source),
  ]
    .filter(
      (w) =>
        w.isWordLike &&
        w.segment.length >= 4 &&
        w.segment.length <= 22 &&
        !stop.test(w.segment),
    )
    .map((w) => w.segment);
  return [...new Set(words)].slice(0, 3);
}
export function editorialVisual(
  source: string,
  context: string,
  preferred: StoryboardAsset,
  labels: string[] = [],
) {
  const local = storyboardAssets(source),
    global = storyboardAssets(context);
  // Context alone is insufficient: a scene must contain a related object/action.
  const related = (asset: StoryboardAsset) =>
    global.includes(asset) &&
    (
      {
        search:
          /algorithm|array|element|coding|halv|sorted|डेटा|ऐरे|एलिमेंट|एल्गोरिदम|आधा|कोडिंग|स्ट्रक्चर/iu,
        inbox:
          /triage|mental buffer|clear head|clarity|sender|subject|sort.*email/iu,
        food: /serve|dough|flour|sattu|परोस|आटा|सत्तू/iu,
        transport: /QR|ticket|turnstile|टिकट|कार्ड|प्रवेश/iu,
        calendar: /agenda|appointment|मुलाकात/iu,
      } as Partial<Record<StoryboardAsset, RegExp>>
    )[asset]?.test(source);
  const assetKey =
    subjects.includes(preferred) && local.includes(preferred)
      ? preferred
      : (subjects.find((a) => local.includes(a)) ??
        (isBinarySearchScene(source, context) ? "search" : undefined) ??
        subjects.find(related) ??
        "concept");
  return {
    assetKey: assetKey as StoryboardAsset,
    labels: labels.length ? [...labels] : editorialLabels(source),
  };
}
export function illustratedStoryboard(
  board: Storyboard,
  content: string,
): Storyboard {
  return {
    ...board,
    beats: board.beats.map((b) => ({
      ...b,
      ...editorialVisual(
        content.slice(b.sourceStart, b.sourceEnd),
        content,
        b.assetKey,
        b.assetKey === "concept" || b.assetKey === "none" ? [] : b.labels,
      ),
    })),
  };
}
