import { getLanguage } from "@creator-pulse/contracts";

export function shortFormGuidance(language: string, durationSeconds: number) {
  const locale = getLanguage(language);
  const low = Math.round(durationSeconds * 1.7);
  const high = Math.round(durationSeconds * 2.35);
  return [
    locale?.promptGuidance,
    "Use the creator’s explicit brief as the priority and their audience profile to choose one familiar situation, vocabulary and level of detail. Never assume personal experiences, demographics or local trends that were not supplied.",
    "Write three genuinely different one-line hooks that start inside a recognizable moment, ask a specific question, or show a concrete contrast. Each hook should lead directly into the same script body.",
    "Write the body as 2–4 short spoken paragraphs. In each paragraph, have the viewer picture a concrete object, see an action, or follow one worked example. Show a change or payoff. Use a clearly hypothetical example when a claim is unsupported.",
    "Keep the names of dishes, places and other entities recognizable in the selected language. Explain unfamiliar terms once in everyday words. Pick one form of address and read each line aloud before finalizing. Rewrite literal translations, invented expressions and awkward metaphors as plain descriptions of what the viewer can see or do.",
    "For algorithm explainers, use one small concrete input and trace the exact steps and result. For binary search on an ascending array, keep the left half if the target is smaller than the midpoint value (right = mid - 1), and keep the right half if it is larger (left = mid + 1).",
    `Budget roughly ${low}–${high} spoken words across one selected hook, the body and the close. Treat that as a pacing guide. Give one specific next action that follows from the example.`,
    "Keep hooks and the CTA in their own fields. Do not repeat either in the body. Remove filler introductions, generic advice, unsupported numbers, forced slang and bracketed production directions.",
  ]
    .filter(Boolean)
    .join("\n");
}
