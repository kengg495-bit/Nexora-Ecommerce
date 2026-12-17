import { isConfigured } from "@/lib/env";

/** Shown when the Supabase environment variables are missing, so a fresh checkout explains itself. */
export function SetupNotice() {
  if (isConfigured) return null;
  return (
    <div className="notice warn" role="status">
      <b>Supabase is not connected yet.</b> Copy <code>web/.env.example</code> to <code>web/.env.local</code> and fill
      in <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>. Sign-in will not
      work until then. See <code>web/README.md</code>.
    </div>
  );
}
