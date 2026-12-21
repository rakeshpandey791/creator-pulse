import Link from "next/link";
import { operatorName, PolicyPage } from "../../components/policy-page";

export const metadata = { title: "Privacy · ReelRahi" };

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy notice">
      <p>ReelRahi is an invitation-only beta operated by {operatorName}.</p>
      <h2>What we store</h2>
      <p>
        We use your email address, name and sign-in records to manage your
        account. We store the creator profile, ideas, scripts and edits you save
        so you can return to them. Your browser keeps session credentials so you
        can stay signed in. We record technical and security events to run the
        service and investigate problems.
      </p>
      <h2>Services that help run ReelRahi</h2>
      <p>
        Oracle hosts the beta and MongoDB Atlas stores account and app data.
        When you request AI ideas or a script, we send your prompt and relevant
        creator context to Groq to produce a draft. If email recovery is
        available and you request it, Resend receives your email address and the
        reset instructions so it can deliver the message.
      </p>
      <p>
        If you use the video beta, Modal processes your recording and the script
        content needed to create captions and render your video. Cloudflare R2
        stores the media privately. Recordings are available in ReelRahi for
        seven days and final exports for 30 days.
      </p>
      <h2>Questions and deletion requests</h2>
      <p>
        <Link href="/support">Contact support</Link> for a question about your
        data or <Link href="/support#account-deletion">request deletion</Link>.
      </p>
    </PolicyPage>
  );
}
