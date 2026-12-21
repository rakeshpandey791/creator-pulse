import Link from "next/link";
import { Brand } from "../components/brand";
import { PolicyLinks } from "../components/policy-page";

export default function HomePage() {
  return (
    <main className="site-shell">
      <nav className="nav">
        <Brand />
        <div className="nav-links">
          <Link href="/login">Sign in</Link>
        </div>
      </nav>
      <section className="hero">
        <div>
          <div className="eyebrow">Your ideas. Your voice.</div>
          <h1>Make a video that sounds like you.</h1>
          <p className="lead">
            Turn your ideas into short videos in your voice and language.
          </p>
          <div className="actions">
            <Link className="button button-primary" href="/signup">
              Start creating →
            </Link>
          </div>
        </div>
        <aside className="landing-example" aria-label="Example video idea">
          <div className="landing-example-meta">
            EXAMPLE VIDEO <span>Study tip</span>
          </div>
          <div className="landing-example-content" lang="hi">
            <h2>पढ़ने का आसान नियम</h2>
            <p>ध्यान से पढ़ें, फिर बिना देखे दोहराएं।</p>
            <div className="landing-example-steps">
              <span>पढ़ें</span>
              <span aria-hidden="true">→</span>
              <span>दोहराएं</span>
            </div>
          </div>
          <p className="landing-example-foot">
            An example of an idea you could make your own.
          </p>
        </aside>
      </section>
      <footer className="policy-footer">
        <PolicyLinks />
      </footer>
    </main>
  );
}
