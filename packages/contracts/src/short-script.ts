function spokenKey(text: string) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

function sentences(text: string, language?: string) {
  return [
    ...new Intl.Segmenter(language, { granularity: "sentence" }).segment(text),
  ];
}

/** Remove exact spoken repetitions from a model-written body. */
export function cleanGeneratedScript(script: string, language: string) {
  const seenParagraphs = new Set<string>();
  let previous = "";
  return script
    .trim()
    .split(/\n\s*\n/u)
    .flatMap((paragraph) => {
      const key = spokenKey(paragraph);
      if (seenParagraphs.has(key)) return [];
      seenParagraphs.add(key);
      const kept = sentences(paragraph, language).filter(({ segment }) => {
        const next = spokenKey(segment);
        if (next && next === previous) return false;
        previous = next;
        return true;
      });
      const text = kept
        .map(({ segment }) => segment)
        .join("")
        .trim();
      return text ? [text] : [];
    })
    .join("\n\n");
}

/** Preserve approved words while avoiding a hook/closing spoken twice. */
export function composeSpokenScript(
  hook: string | undefined,
  script: string,
  cta: string,
  formatClosing: (value: string) => string = (value) => value,
) {
  const body = script.trim();
  const starts = sentences(body);
  const hookKey = spokenKey(hook ?? "");
  const ctaKey = spokenKey(cta);
  const sentenceKeys = starts.map(({ segment }) => spokenKey(segment));
  const boundaryMatches = (key: string, tail = false) => {
    if (!key) return false;
    let combined = "";
    const words = tail ? [...sentenceKeys].reverse() : sentenceKeys;
    for (const part of words) {
      combined = (tail ? [part, combined] : [combined, part])
        .filter(Boolean)
        .join(" ");
      if (combined === key) return true;
      if (combined.length >= key.length) return false;
    }
    return false;
  };
  return [
    hook?.trim() && !boundaryMatches(hookKey) ? hook.trim() : "",
    body,
    cta.trim() && !boundaryMatches(ctaKey, true)
      ? formatClosing(cta.trim())
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
