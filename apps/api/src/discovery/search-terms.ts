const searchFiller = new Set([
  "a",
  "an",
  "and",
  "about",
  "are",
  "can",
  "for",
  "how",
  "in",
  "is",
  "of",
  "on",
  "please",
  "the",
  "to",
  "what",
  "why",
  "with",
  "और",
  "का",
  "की",
  "के",
  "क्या",
  "कैसे",
  "पर",
  "में",
  "से",
  "है",
  "हैं",
]);

export function searchTerms(query: string): string[] {
  const words =
    query.toLocaleLowerCase("en-US").match(/[\p{L}\p{M}\p{N}]+(?:\+\+|#)?/gu) ??
    [];
  const subject = words.filter((word) => !searchFiller.has(word));
  return [...new Set(subject.length ? subject : words)].slice(0, 8);
}

export function searchTermPattern(term: string): string {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const word = "[\\p{L}\\p{M}\\p{N}+#]";
  return `(?<!${word})${escaped}(?!${word})`;
}
