import Link from "next/link";
import { Brand } from "../components/brand";
import { PolicyLinks } from "../components/policy-page";
import { CreatorShowcase } from "../components/homepage/creator-showcase";
import styles from "../components/homepage/showcase.module.css";

export default function HomePage() {
  return (
    <main className={styles.home}>
      <a className={styles.skipLink} href="#home-content">
        Skip to content
      </a>
      <header className={styles.header}>
        <nav className={styles.navigation} aria-label="Main navigation">
          <Brand />
          <div className={styles.navLinks}>
            <a className={styles.desktopLink} href="#how-it-works">
              How it works
            </a>
            <a className={styles.desktopLink} href="#examples">
              Examples
            </a>
            <Link href="/login">Sign in</Link>
          </div>
        </nav>
      </header>
      <div className={styles.content} id="home-content">
        <div className={styles.introduction}>
          <h1>
            Turn your idea
            <br className={styles.desktopBreak} /> into a Reel.
          </h1>
          <p className={styles.lead}>
            Write a script, add narration, and build a short video with captions
            and animated diagrams.
          </p>
          <p className={styles.languages}>Hindi, Hinglish and English</p>
          <Link
            className={`button button-primary ${styles.cta}`}
            href="/signup"
          >
            Create your first Reel <span aria-hidden="true">→</span>
          </Link>
          <p className={styles.invitation}>
            Private beta. An invitation code is required.
          </p>
        </div>
        <CreatorShowcase />
        <section className={styles.faq} aria-labelledby="faq-title">
          <h2 id="faq-title">Questions before starting</h2>
          <details open>
            <summary>Do I need an invitation?</summary>
            <p>The current beta requires an invitation code.</p>
          </details>
          <details>
            <summary>Can I use my own voice?</summary>
            <p>
              You can record or upload narration. AI voice availability depends
              on your account.
            </p>
          </details>
          <details>
            <summary>Can I publish to Instagram?</summary>
            <p>
              Eligible connected professional accounts can use direct posting.
              You can also download an MP4 and share it manually.
            </p>
          </details>
        </section>
      </div>
      <footer className={styles.footer}>
        <span>© ReelRahi</span>
        <PolicyLinks />
      </footer>
    </main>
  );
}
