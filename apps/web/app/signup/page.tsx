import Link from "next/link";
import { AuthForm } from "../../components/auth-form";
import { Brand } from "../../components/brand";
import { PolicyLinks } from "../../components/policy-page";

export default function SignupPage() {
  return (
    <main className="site-shell">
      <nav className="nav">
        <Brand />
      </nav>
      <section className="auth-layout">
        <div className="auth-card">
          <div className="eyebrow">Start with context</div>
          <h1>Your next good idea starts here.</h1>
          <p className="helper">
            A few quick details help us make your first signal useful.
          </p>
          <AuthForm mode="signup" />
          <p className="form-note">
            Already have an account?{" "}
            <Link href="/login">
              <u>Sign in</u>
            </Link>
          </p>
        </div>
      </section>
      <footer className="policy-footer">
        <PolicyLinks />
      </footer>
    </main>
  );
}
