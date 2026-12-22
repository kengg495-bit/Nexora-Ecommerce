import type { Metadata } from "next";
import { OnboardingForm } from "./OnboardingForm";
import { AppTopbar } from "@/components/AppTopbar";
import { requireUser } from "@/lib/auth";
import { GOALS, readGoal } from "@/lib/goals";

export const metadata: Metadata = { title: "Set up your business" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const goal = readGoal((await searchParams).goal);
  const { user } = await requireUser(goal ? `/onboarding?goal=${goal}` : "/onboarding");
  const name = (user.user_metadata?.full_name ?? user.user_metadata?.name ?? "") as string;
  return (
    <>
      <AppTopbar email={user.email} />
      <div className="prose stack">
        <h1>Welcome{name ? `, ${name.split(" ")[0]}` : ""}! What kind of business do you run?</h1>
        <p className="muted">This takes one minute. You can change it later.</p>
        {goal && <p className="notice">{GOALS[goal].onboardingLine}</p>}
        <OnboardingForm />
      </div>
    </>
  );
}
