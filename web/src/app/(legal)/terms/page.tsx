import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <article>
      <h1>Terms of Service</h1>
      <p className="muted">Last updated: December 16, 2026</p>

      <h2>1. The service</h2>
      <p>
        Verity gives ecommerce businesses reports about sales, costs, returns, payouts and ads. Numbers depend on the data you
        connect or upload. Estimates are marked as estimates. Verity is a tool to help you decide; it is not
        accounting, tax or legal advice.
      </p>

      <h2>2. Your account</h2>
      <p>
        Keep your login safe. You are responsible for what happens in your account and for the people you invite to
        your business. The owner of a business controls who has access.
      </p>

      <h2>3. Your data</h2>
      <p>
        You own your business data. You give us permission to store and process it only to provide the service. You
        confirm you are allowed to upload or connect the data you give us, including buyer data.
      </p>

      <h2>4. Free trial and payment</h2>
      <p>New businesses get a 14-day free trial. Paid plans, prices and billing terms will be shown before you pay.</p>

      <h2>5. Acceptable use</h2>
      <p>Do not use Verity to break the law, break platform rules, or access data you are not allowed to access.</p>

      <h2>6. Ending your account</h2>
      <p>You can delete your business at any time in Settings. We may suspend accounts that break these terms.</p>

      <h2>7. Liability</h2>
      <p>
        <i>[To be written with a lawyer: limits of liability, governing law (Philippines), and dispute venue.]</i>
      </p>
    </article>
  );
}
