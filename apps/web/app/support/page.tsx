import { PolicyPage, supportEmail } from "../../components/policy-page";

export const metadata = { title: "Support · ReelRahi" };

export default function SupportPage() {
  return (
    <PolicyPage title="Support">
      <p>
        Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> from the
        address you use with ReelRahi. Include the page you were on and what
        happened. Keep passwords, reset links and beta codes out of your
        message.
      </p>
      <section id="account-deletion">
        <h2>Request account deletion</h2>
        <p>
          <a
            href={`mailto:${supportEmail}?subject=${encodeURIComponent("Delete my ReelRahi account")}`}
          >
            Email a deletion request
          </a>{" "}
          from your account address. We’ll verify the request and explain what
          account data and saved drafts can be removed and which records need to
          be kept.
        </p>
      </section>
    </PolicyPage>
  );
}
