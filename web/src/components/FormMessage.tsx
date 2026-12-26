/** `values`: what was typed, so a form that failed keeps it. */
export type FormState = { error?: string; message?: string; values?: Record<string, string> } | undefined;

export function FormMessage({ state }: { state: FormState }) {
  if (state?.error) return <p className="notice error" role="alert">{state.error}</p>;
  if (state?.message) return <p className="notice ok" role="status">{state.message}</p>;
  return null;
}
