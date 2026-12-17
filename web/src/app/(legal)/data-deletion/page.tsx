import type { Metadata } from "next";

export const metadata: Metadata = { title: "Delete your data" };

export default function DataDeletionPage() {
  return (
    <article>
      <h1>How to delete your data</h1>
      <p>You can remove your data from Verity at any time.</p>

      <h2>Delete a business</h2>
      <ol>
        <li>Log in and open the business.</li>
        <li>Go to <b>Settings</b>.</li>
        <li>Under <b>Delete this business</b>, type the business name and confirm.</li>
      </ol>
      <p>This removes the business, its team, and all its orders, products and reports.</p>

      <h2>Delete your whole account</h2>
      <p>
        Email us at <i>[support email to be added]</i> from the email you sign in with, and write &quot;Delete my
        account&quot;. We confirm within 3 working days and finish within 30 days.
      </p>

      <h2>Disconnect Facebook, Instagram, TikTok or Shopee</h2>
      <p>
        You can remove Verity&apos;s access from the platform&apos;s own settings at any time (for example Facebook
        Settings → Business Integrations). When access is removed, we stop pulling new data and delete the stored
        data from that connection within 30 days.
      </p>
    </article>
  );
}
