import type { Metadata } from "next";
import { OnboardingForm } from "./OnboardingForm";
import { AppTopbar } from "@/components/AppTopbar";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  const { user } = await requireUser("/onboarding");
  const name = (user.user_metadata?.full_name ?? user.user_metadata?.name ?? "") as string;
  return (
    <>
      <AppTopbar email={user.email} />
      <div className="prose stack">
        <h1>Welcome{name ? `, ${name.split(" ")[0]}` : ""}! What kind of business do you run?</h1>
        <p className="muted">This takes one minute. You can change it later.</p>
        <OnboardingForm />
      </div>
    </>
  );
}
