import Link from "next/link";
import { AuthForm } from "../../components/auth-form";
import { Brand } from "../../components/brand";
import { PolicyLinks } from "../../components/policy-page";

export default function LoginPage() {
  return (
    <main className="site-shell">
      <nav className="nav">
        <Brand />
      </nav>
      <section className="auth-layout">
        <div className="auth-card">
          <div className="eyebrow">Welcome back</div>
          <h1>Welcome back.</h1>
          <p className="helper">
            Sign in to keep your ideas and audience context close.
          </p>
          <AuthForm mode="login" />
          <p className="form-note">
            New here?{" "}
            <Link href="/signup">
              <u>Create an account</u>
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
