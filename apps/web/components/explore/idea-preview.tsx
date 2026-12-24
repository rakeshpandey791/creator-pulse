import type { IdeaCard } from "../../lib/api";

/** Lightweight concept art, not an exported video or a promised scene plan. */
export function IdeaPreview({ idea }: { idea: IdeaCard }) {
  // Prefer the title: generic summaries often mention habits across all cards.
  const text = idea.title;
  const kind = /water|hydrat|पानी|बोतल/iu.test(text)
    ? "water"
    : /walk|walking|वॉक|सैर|टहल/iu.test(text)
      ? "walk"
      : /habit|calendar|आदत|कैलेंडर|याद/iu.test(text)
        ? "habit"
        : /room|corner|mat|कोना|जगह|मैट/iu.test(text)
          ? "room"
          : idea.nicheId.endsWith("000002")
            ? "food"
            : idea.nicheId.endsWith("000003")
              ? "money"
              : idea.nicheId.endsWith("000004")
                ? "learning"
                : "story";
  return (
    <svg
      viewBox="0 0 360 140"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 118h324" stroke="#ddd6cc" />
      {kind === "walk" && (
        <>
          <path d="M46 107 65 80h17l13 18 20 8q7 4 5 12H45Z" fill="#fff" />
          <path d="m77 83 10 10m-4-13 10 11M49 116h69" stroke="#9b431d" />
          <path d="m132 107 19-27h17l13 18 20 8q7 4 5 12h-75Z" fill="#9b431d" />
          <path d="m163 83 10 10m-4-13 10 11" stroke="#fff" />
          <path d="M248 118V37h49v81M248 37l30 8v73" fill="#f5e8de" />
          <circle cx="271" cy="83" r="2" fill="#9b431d" />
          <path d="m301 113 25-15" stroke="#9b431d" strokeDasharray="3 5" />
        </>
      )}
      {kind === "room" && (
        <>
          <path d="M126 22v96m-16 0-40 18" stroke="#ddd6cc" />
          <path d="M46 65h36v36H46Zm0 20h36m-36 16v17m36-17v17" />
          <path d="M95 88h20m-6-5 6 5-6 5" stroke="#9b431d" />
          <path d="m151 99-27 31h126l18-31Z" fill="#9b431d" />
          <path d="m153 104-17 21h108l13-21Z" fill="#f5e8de" />
          <ellipse cx="265" cy="115" rx="7" ry="16" fill="#fff" />
          <path d="m303 100 5 18h18l5-18Z" fill="#fff" />
          <path
            d="M317 100q-24-29-25-15 17-1 25 15Zm0 0q3-36 20-24-14 5-20 24Z"
            fill="#9b431d"
          />
        </>
      )}
      {kind === "habit" && (
        <>
          <rect x="56" y="48" width="98" height="70" rx="5" fill="#fff" />
          <path d="M56 68h98V53q0-5-5-5H61q-5 0-5 5Z" fill="#9b431d" />
          <path d="M77 41v14m55-14v14" />
          {[79, 105, 131].map((x) => (
            <circle key={x} cx={x} cy="86" r="3" fill="#ddd6cc" stroke="none" />
          ))}
          <circle cx="105" cy="103" r="3" fill="#9b431d" stroke="none" />
          <rect
            x="182"
            y="63"
            width="65"
            height="55"
            rx="3"
            fill="#fff"
            stroke="#9b431d"
          />
          <path d="M194 78h40m-40 11h30m-30 11h20" />
          <circle cx="291" cy="91" r="24" fill="#9b431d" stroke="#9b431d" />
          <path d="m280 91 8 8 14-17" stroke="#fff" strokeWidth="3" />
        </>
      )}
      {kind === "water" && (
        <>
          <rect x="34" y="103" width="59" height="15" rx="3" fill="#fff" />
          <rect x="112" y="64" width="25" height="54" rx="5" fill="#9b431d" />
          <rect x="118" y="55" width="13" height="9" rx="2" fill="#fff" />
          <rect x="172" y="78" width="55" height="40" rx="4" fill="#fff" />
          <path d="M183 78q16-23 32 0" />
          <rect x="233" y="84" width="17" height="34" rx="3" fill="#9b431d" />
          <path d="m283 80 5 38h28l5-38Z" fill="#fff" />
          <path d="m286 98 3 20h27l2-20Z" fill="#f5e8de" stroke="none" />
          <path d="M286 98h32" stroke="#9b431d" />
        </>
      )}
      {kind === "food" && (
        <>
          <path d="M75 64h210q-15 54-105 54T75 64Z" fill="#fff" />
          <ellipse cx="180" cy="64" rx="105" ry="22" fill="#f5e8de" />
          <path d="m137 62 20-10 25 12 27-10 20 9" stroke="#9b431d" />
          <path
            d="M151 28q-8 8 0 15m29-22q-8 8 0 15m29-8q-8 8 0 15"
            stroke="#9b431d"
          />
        </>
      )}
      {kind === "money" && (
        <>
          <rect x="68" y="35" width="104" height="83" rx="5" fill="#fff" />
          <path d="M85 55h70M85 72h35m-35 17h48" />
          <path
            d="M205 118V87h25v31m14 0V67h25v51m14 0V42h25v76"
            fill="#f5e8de"
            stroke="#9b431d"
          />
        </>
      )}
      {kind === "learning" && (
        <>
          <path
            d="M64 49q57-25 116 0 59-25 116 0v69q-59-25-116 0-59-25-116 0Z"
            fill="#fff"
          />
          <path
            d="M180 49v69m-94-49q35-8 69 0m-69 17q35-8 69 0m51-17q35-8 69 0m-69 17q35-8 69 0"
            stroke="#9b431d"
          />
        </>
      )}
      {kind === "story" && (
        <>
          <rect x="65" y="28" width="74" height="90" rx="8" fill="#fff" />
          <path d="M80 47h44m-44 16h30m-30 16h38" />
          <path d="M159 81h40m-8-8 8 8-8 8" stroke="#9b431d" />
          <rect x="221" y="41" width="71" height="77" rx="6" fill="#f5e8de" />
          <path d="m235 81 13 13 30-35" stroke="#9b431d" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}
