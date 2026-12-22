// Phase 6.6: what a visitor came for, carried from the landing page through sign-up to onboarding.
// Only known goals are kept, so a link cannot put its own text on the page.

export const GOALS = {
  audit: {
    signupTitle: "Get your free Profit Leak Audit",
    signupLine: "Create your account, then upload last month's Shopee or TikTok export. No card needed.",
    onboardingLine: "Next: upload last month's export, or try a sample shop. Your Profit Leak Audit is ready in minutes.",
  },
} as const;

export type Goal = keyof typeof GOALS;

export function readGoal(v: unknown): Goal | null {
  return typeof v === "string" && Object.hasOwn(GOALS, v) ? (v as Goal) : null;
}

/** Where sign-up sends a new person: onboarding, keeping the goal. */
export function signupNext(goal: Goal | null) {
  return goal ? `/onboarding?goal=${goal}` : "/onboarding";
}
