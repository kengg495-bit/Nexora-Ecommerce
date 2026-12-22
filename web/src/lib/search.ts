// Ctrl K search: page matching and query clean-up. Orders and products are searched on the server.

export type SearchPage = { href: string; label: string; section?: string };

/** Trim, cap at 60 characters and drop characters that break a PostgREST "or" filter. */
export function cleanQuery(q: string): string {
  return q.replace(/[%,()*"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Pages whose name (or section) matches every word typed; names that start with the text come first. */
export function matchPages(pages: SearchPage[], q: string, limit = 6): SearchPage[] {
  const text = q.trim().toLowerCase();
  if (!text) return pages.slice(0, limit);
  const words = text.split(/\s+/);
  return pages
    .map((p, i) => {
      const label = p.label.toLowerCase();
      const hay = `${label} ${(p.section ?? "").toLowerCase()}`;
      if (!words.every((w) => hay.includes(w))) return null;
      const score = label.startsWith(text) ? 0 : label.split(/\s+/).some((w) => w.startsWith(words[0])) ? 1 : 2;
      return { p, score, i };
    })
    .filter((x): x is { p: SearchPage; score: number; i: number } => x !== null)
    .sort((a, b) => a.score - b.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.p);
}
