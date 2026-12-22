import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <article>
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated: December 16, 2026</p>

      <p>
        Verity (&quot;we&quot;) helps ecommerce businesses in the Philippines see their real profit. This policy explains what
        personal data we collect, why, and your rights under the Data Privacy Act of 2012 (Republic Act No. 10173).
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account data:</b> your name, email, and profile picture if you sign in with Google.</li>
        <li><b>Business data:</b> your shop name, the channels you sell on, and the team members you invite.</li>
        <li>
          <b>Store data you connect or upload:</b> orders, products, costs, payouts and ad spend from Shopee, TikTok
          Shop, Lazada, Meta, couriers or files you upload. This can include your buyers&apos; names, phone numbers and
          addresses.
        </li>
        <li><b>Usage data:</b> sign-ins and the changes made in your business (the activity log).</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your account and show your profit, returns, fees and payouts.</li>
        <li>To let you share access with your team under the role you choose.</li>
        <li>To keep the service secure and to fix problems.</li>
      </ul>
      <p>We do not sell personal data. We do not use your buyers&apos; data for our own marketing.</p>

      <h2>Data from connected platforms</h2>
      <p>
        When you connect a marketplace or ad account, we only request the access needed to show your numbers. We follow
        each platform&apos;s data rules, including limits on keeping and sharing buyer data. You can disconnect at any
        time.
      </p>

      <h2>Who we share it with</h2>
      <p>
        Service providers that host or process data for us (for example our database and hosting providers), under
        contracts that protect it. We may also disclose data when the law requires it.
      </p>

      <h2>How long we keep it</h2>
      <p>
        While your account is active. When you delete a business or your account, we delete its data within 30 days,
        except records we must keep by law.
      </p>

      <h2>Your rights</h2>
      <p>
        You may ask to access, correct, download or delete your data, and you may object to processing. See{" "}
        <Link href="/data-deletion">how to delete your data</Link>. You can also complain to the National Privacy
        Commission.
      </p>

      <h2>Contact</h2>
      <p>Data Protection Officer: <i>[name and email to be added]</i></p>
    </article>
  );
}
