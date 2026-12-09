import Link from "next/link";

/** The visual identity is independent of legacy account and storage keys. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand" href={href}>
      <svg
        className="brand-mark"
        viewBox="0 0 64 64"
        aria-hidden="true"
        focusable="false"
      >
        <rect width="64" height="64" rx="17" fill="#9B431D" />
        <path
          d="M17 45V25c0-5.5 4.5-10 10-10h2c7.7 0 13 4.2 13 10.3 0 5.2-4.3 8.7-10.8 8.7H25"
          fill="none"
          stroke="#fff"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M29 34c6.8 0 10.1 5 14.5 12"
          fill="none"
          stroke="#fff"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path d="M45 18v14l10-7z" fill="#fff" />
      </svg>
      <span>ReelRahi</span>
    </Link>
  );
}
