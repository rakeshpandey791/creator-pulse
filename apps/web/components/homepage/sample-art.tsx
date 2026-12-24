import type { SampleCategory } from "./samples";
import styles from "./showcase.module.css";

function Person({
  seated = false,
  walking = 0,
}: {
  seated?: boolean;
  walking?: number;
}) {
  return (
    <g className={styles.person}>
      <circle cx="120" cy="78" r="15" />
      <path d="M120 94v57" />
      <path d={seated ? "M120 111h34" : "M98 123l22-14 25 12"} />
      <path
        d={
          seated
            ? "M120 151h39v38"
            : `M120 151l${-20 - walking} 49m${20 + walking}-49l${20 + walking} 49`
        }
      />
      {seated && <path className={styles.mutedStroke} d="M108 140v24h39v37" />}
    </g>
  );
}

/** A deterministic scene at a given time, shared by the hero and thumbnails. */
export function SampleArt({
  category,
  step = 0,
  progress = 0,
}: {
  category: SampleCategory;
  step?: number;
  progress?: number;
}) {
  const ease = 1 - Math.pow(1 - progress, 3);
  const pulse = Math.sin(progress * Math.PI * 4);
  return (
    <svg
      viewBox="0 0 240 260"
      className={styles.art}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {category === "Food" && (
        <>
          <ellipse
            cx="120"
            cy="199"
            rx="87"
            ry="16"
            className={styles.softFill}
          />
          {step === 0 && (
            <>
              <path
                d="M56 139q64 63 128 0-64-44-128 0z"
                className={styles.clayFill}
              />
              <ellipse cx="120" cy="137" rx="39" ry="17" />
              <g transform={`translate(0 ${-56 * (1 - ease)})`}>
                {[0, 1, 2, 3, 4].map((n) => (
                  <circle
                    key={n}
                    cx={98 + n * 11}
                    cy={128 + (n % 2) * 7}
                    r="4"
                    className={styles.accentFill}
                  />
                ))}
              </g>
              <path d="M93 64h54l-8 22h-38z" />
              <path
                d="M118 95v16m-6-6 6 6 6-6"
                className={styles.accentStroke}
              />
            </>
          )}
          {step === 1 && (
            <>
              <path d="M58 170h124m-109 0-8 15m102-15 8 15" />
              <g transform={`rotate(${ease * 30} 120 132)`}>
                <circle cx="120" cy="132" r="39" className={styles.clayFill} />
                <path
                  d="M102 108q15-8 29 0m-31 32 12 7m22-23 9 9"
                  className={styles.accentStroke}
                />
              </g>
              {[84, 120, 156].map((x, n) => (
                <path
                  key={x}
                  d="M0 0q-7-8 0-16t0-16"
                  transform={`translate(${x} ${79 - Math.sin(progress * Math.PI * 3 + n) * 7})`}
                  className={styles.mutedStroke}
                />
              ))}
              <path
                d="M88 192q8-17 16 0m8 0q8-17 16 0m8 0q8-17 16 0"
                className={styles.accentStroke}
              />
            </>
          )}
          {step === 2 && (
            <>
              <g transform={`translate(0 ${25 * (1 - ease)})`}>
                <circle cx="88" cy="161" r="27" className={styles.clayFill} />
                <circle cx="120" cy="153" r="27" className={styles.clayFill} />
                <path
                  d="M73 151q13-6 25 0m11-11 16-2"
                  className={styles.accentStroke}
                />
                <path
                  d="M146 157h58q-4 37-29 37t-29-37z"
                  className={styles.clayFill}
                />
                <path
                  d="M151 156q23-32 47 0m-36-9 8 3m9-9 7 6"
                  className={styles.accentStroke}
                />
              </g>
              <path d="m108 79 9 9 18-21" className={styles.accentStroke} />
            </>
          )}
        </>
      )}
      {category === "Fitness" && (
        <>
          <path d="M40 212h160" className={styles.mutedStroke} />
          <g transform={`translate(${step === 2 ? -18 + ease * 35 : 0} 0)`}>
            <Person seated={step === 0} walking={step === 2 ? pulse * 12 : 0} />
          </g>
          {step === 0 && (
            <path
              d="M169 96V55h41v41zm11-28v16m9-16v16"
              className={styles.accentStroke}
            />
          )}
          {step === 1 && (
            <path
              d={`M174 ${123 - ease * 37}v-32m-8 8 8-8 8 8`}
              className={styles.accentStroke}
            />
          )}
          {step === 2 && (
            <path
              d="M173 147h32m-8-8 8 8-8 8"
              className={styles.accentStroke}
            />
          )}
        </>
      )}
      {category === "Learning" && (
        <>
          <path
            d="M25 208q24-10 48 0t48 0 48 0 48 0m-184 12q24-10 48 0t48 0 48 0"
            className={styles.waterStroke}
          />
          {(step === 0 || step === 1) && (
            <g className={styles.accentStroke}>
              <circle cx="184" cy="68" r="22" className={styles.clayFill} />
              <path d="M184 32v-8m0 88v-8m-36-36h-8m88 0h-8m-61-25-6-6m62 62-6-6m0-50 6-6m-62 62 6-6" />
            </g>
          )}
          {step === 0 && (
            <path d="M101 153q-23 30 0 36t0-36z" className={styles.waterFill} />
          )}
          {step === 1 &&
            [62, 94, 126].map((x, n) => (
              <path
                key={x}
                d="M0 0q-8-12 0-24t0-24m-7 5 7-5 7 5"
                transform={`translate(${x} ${188 - ease * 57 - n * 8})`}
                className={styles.waterStroke}
              />
            ))}
          {step >= 2 && (
            <g transform={`translate(${step === 2 ? (1 - ease) * -17 : 0} 0)`}>
              <path
                d="M66 117c-28 0-31-39-7-47 6-26 34-33 52-16 19-26 55-15 57 9 31-2 43 47 11 54z"
                className={styles.clayFill}
              />
              {step === 2 &&
                [88, 117, 145].map((x) => (
                  <circle
                    key={x}
                    cx={x}
                    cy="91"
                    r="4"
                    className={styles.waterFill}
                  />
                ))}
            </g>
          )}
          {step === 3 &&
            [70, 101, 132, 164].map((x, n) => (
              <path
                key={x}
                d="m0 0-5 13"
                transform={`translate(${x} ${132 + ((progress * 65 + n * 17) % 65)})`}
                className={styles.waterStroke}
              />
            ))}
        </>
      )}
      {category === "Money" && (
        <>
          {[0, 1, 2].map((n) => {
            const grouped = step > 0;
            const x = grouped ? 34 : 49 + n * 38;
            const y = grouped ? 64 + n * 52 : 72 + n * 25;
            return (
              <g key={n} transform={`translate(${x} ${y})`}>
                <path
                  d="M0 0h35v42l-6-4-6 4-6-4-6 4-6-4-5 4z"
                  className={styles.paperFill}
                />
                <path
                  d="M8 10h19m-19 9h13m-13 9h17"
                  className={styles.mutedStroke}
                />
                {grouped && (
                  <path
                    d="M45 19h17m-5-5 5 5-5 5"
                    className={styles.accentStroke}
                  />
                )}
              </g>
            );
          })}
          {step > 0 &&
            ["Home", "Food", "Travel"].map((label, n) => (
              <g key={label} transform={`translate(111 ${65 + n * 52})`}>
                <rect
                  width="100"
                  height="40"
                  rx="7"
                  className={step === 2 ? styles.clayFill : styles.paperFill}
                />
                <text x="10" y="25" className={styles.svgLabel}>
                  {label}
                </text>
                {step === 2 && (
                  <path
                    d={`M10 34h${(60 - n * 13) * ease}`}
                    className={styles.accentStroke}
                  />
                )}
              </g>
            ))}
        </>
      )}
      {category === "Work" && (
        <>
          {[0, 1, 2, 3].map((n) => (
            <g
              key={n}
              transform={`translate(38 ${56 + n * 43})`}
              opacity={step === 2 && n !== 1 ? 0.2 : 1}
            >
              <rect
                width="164"
                height="34"
                rx="7"
                className={
                  step > 0 && n === 1 ? styles.clayFill : styles.paperFill
                }
              />
              <rect x="12" y="10" width="14" height="14" rx="3" />
              <path
                d="M40 17h99"
                className={
                  step > 0 && n === 1 ? styles.accentStroke : styles.mutedStroke
                }
              />
              {step === 2 && n === 1 && (
                <path
                  d="m14 17 4 4 11-13"
                  className={styles.accentStroke}
                  opacity={ease}
                />
              )}
            </g>
          ))}
        </>
      )}
      {category === "Lifestyle" && (
        <>
          {step === 0 && (
            <>
              <path
                d="M67 120h89v50q0 30-44 30t-45-30zm89 8h15q25 0 17 26-6 12-32 12m-98 43h120"
                className={styles.clayFill}
              />
              {[90, 115, 140].map((x, n) => (
                <path
                  key={x}
                  d="M0 0q-7-10 0-20t0-20"
                  transform={`translate(${x} ${101 - Math.sin(progress * Math.PI * 3 + n) * 7})`}
                  className={styles.mutedStroke}
                />
              ))}
            </>
          )}
          {step === 1 && (
            <>
              <path
                d="M37 211q40-35 84-29t82-25"
                className={styles.mutedStroke}
              />
              <circle cx="185" cy="65" r="21" className={styles.clayFill} />
              <g transform={`translate(${-35 + ease * 45} -7)`}>
                <Person walking={pulse * 12} />
              </g>
              <path
                d="M44 151V92m-18 42 18-42 18 42"
                className={styles.accentStroke}
              />
            </>
          )}
          {step === 2 && (
            <g
              transform={`translate(120 130) scale(${0.92 + ease * 0.08}) translate(-120 -130)`}
            >
              <rect
                x="50"
                y="44"
                width="140"
                height="173"
                rx="9"
                className={styles.paperFill}
              />
              <rect
                x="62"
                y="56"
                width="116"
                height="123"
                rx="4"
                className={styles.clayFill}
              />
              <circle cx="148" cy="81" r="12" />
              <path
                d="m64 161 36-44 25 25 16-16 35 35M96 198h48"
                className={styles.accentStroke}
              />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
