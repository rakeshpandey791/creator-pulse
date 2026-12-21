import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "./brand";

export const supportEmail = "rakeshpandey791@gmail.com";
export const operatorName = "Rakesh Pandey";

export function PolicyLinks() {
  return (
    <nav className="nav-links" aria-label="ReelRahi policies and support">
      <Link href="/privacy">Privacy</Link>
      <Link href="/terms">Beta terms</Link>
      <Link href="/support">Support</Link>
    </nav>
  );
}

export function PolicyPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="site-shell">
      <div className="nav policy-nav">
        <Brand />
        <PolicyLinks />
      </div>
      <article className="policy-page">
        <h1>{title}</h1>
        {children}
      </article>
    </main>
  );
}
