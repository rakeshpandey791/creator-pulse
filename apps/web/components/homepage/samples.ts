export type SampleCategory =
  "Food" | "Fitness" | "Money" | "Learning" | "Work" | "Lifestyle";

export type CreatorSample = {
  category: SampleCategory;
  title: string;
  language: string;
  lang: string;
  summary: string;
  steps: { label: string; caption: string }[];
};

/** Public, illustrative content. No creator recordings or provider calls. */
export const creatorSamples: CreatorSample[] = [
  {
    category: "Food",
    title: "Bihar litti chokha",
    language: "Hindi",
    lang: "hi",
    summary: "सत्तू भरें। सेंकें। चोखे के साथ परोसें।",
    steps: [
      { label: "Fill", caption: "आटे में सत्तू भरकर लिट्टी बनाएं।" },
      { label: "Cook", caption: "लिट्टी को घुमाते हुए अच्छी तरह सेंकें।" },
      { label: "Serve", caption: "गरम लिट्टी को चोखे के साथ परोसें।" },
    ],
  },
  {
    category: "Fitness",
    title: "A small movement break",
    language: "Hinglish",
    lang: "en-IN",
    summary: "Ek chhota break, phir apne din par wapas.",
    steps: [
      {
        label: "Pause",
        caption: "Kaafi der se baithe ho? Ek chhota break lo.",
      },
      { label: "Stand", caption: "Aaram se khade ho jao." },
      { label: "Walk", caption: "Thoda chalo, phir apne din par wapas." },
    ],
  },
  {
    category: "Money",
    title: "Your month at a glance",
    language: "English",
    lang: "en",
    summary: "See where your spending goes.",
    steps: [
      { label: "Collect", caption: "Start with your everyday expenses." },
      { label: "Group", caption: "Group similar expenses into categories." },
      { label: "Review", caption: "See where your spending goes." },
    ],
  },
  {
    category: "Learning",
    title: "How rain forms",
    language: "English",
    lang: "en",
    summary: "Follow a drop through the water cycle.",
    steps: [
      { label: "Water", caption: "Our journey starts with water on Earth." },
      {
        label: "Vapour",
        caption: "Warmth turns liquid water into water vapour.",
      },
      {
        label: "Cloud",
        caption: "Vapour cools and condenses into tiny droplets.",
      },
      { label: "Rain", caption: "Droplets grow, then fall as rain." },
    ],
  },
  {
    category: "Work",
    title: "One task at a time",
    language: "English",
    lang: "en",
    summary: "Choose one task and give it your attention.",
    steps: [
      {
        label: "Gather",
        caption: "A busy day can pull you in every direction.",
      },
      { label: "Choose", caption: "Choose one task to focus on next." },
      {
        label: "Focus",
        caption: "Give that task your attention, then move on.",
      },
    ],
  },
  {
    category: "Lifestyle",
    title: "A moment worth sharing",
    language: "English",
    lang: "en",
    summary: "A cup of chai. A short walk. A moment to remember.",
    steps: [
      { label: "Chai", caption: "A cup of chai to start the day." },
      { label: "Walk", caption: "A short walk to take in the morning." },
      { label: "Remember", caption: "An everyday moment worth remembering." },
    ],
  },
];

export const sampleDuration = 12;

export function sampleMoment(sample: CreatorSample, seconds: number) {
  const position = Math.max(0, Math.min(seconds, sampleDuration));
  const length = sampleDuration / sample.steps.length;
  const step = Math.min(Math.floor(position / length), sample.steps.length - 1);
  return {
    step,
    progress: Math.min(1, (position - step * length) / length),
    ...sample.steps[step],
  };
}
