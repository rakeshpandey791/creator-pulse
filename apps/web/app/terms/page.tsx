import Link from "next/link";
import { operatorName, PolicyPage } from "../../components/policy-page";

export const metadata = { title: "Beta terms · ReelRahi" };

export default function TermsPage() {
  return (
    <PolicyPage title="Beta terms">
      <p>{operatorName} operates this invite-only ReelRahi beta.</p>
      <h2>Using the beta</h2>
      <p>
        Use ReelRahi to test creating and editing short scripts. Keep your
        account credentials private and submit work you own or have permission
        to use. Review AI drafts for accuracy and permissions before sharing
        them.
      </p>
      <h2>Availability and help</h2>
      <p>
        Beta features may have interruptions and usage limits.{" "}
        <Link href="/support">Report a problem or request help</Link>.
      </p>
    </PolicyPage>
  );
}
