// Goa's public data. The game's own static files (public/data) stay the main source: free, unlimited, always there.
// One small request (functions/api/bundle, a Cloudflare D1 database of public data only) brings what changes between
// releases: today's events, stories, business listings, and only the places edited in the admin since the static files
// were last baked (tools/bake_public_data.py), laid over the static ones. If the API is missing, slow, over its free
// daily limits or down, the static files are used as they are. The API never sees or stores anything about the player
// (a plain GET with no player data in it); the player's progress stays saved in this browser only. ?api=off: files only.

const API = typeof location === 'undefined' || !location.search.includes('api=off');
const WAIT = 4000;   // ms: past this the static files alone are used

type Header = { theme: string; title: string; icon: string; credit: string };
type Patch = { id: string; theme: string; sort?: number; hidden?: boolean } & Record<string, unknown>;
type Bundle = { v: number; themes: Header[]; places: Patch[]; events: unknown[]; stories: unknown[]; businesses: unknown[] };
let bundle: Promise<Bundle | null> | null = null;

function getBundle(): Promise<Bundle | null> {
  bundle ??= (async () => {
    if (!API) return null;
    try {
      const r = await fetch('/api/bundle', { signal: AbortSignal.timeout(WAIT) });
      // (a server without the functions answers with the page itself: only JSON counts)
      if (r.ok && (r.headers.get('content-type') ?? '').includes('application/json')) { const b = await r.json() as Bundle; if (b && b.v === 2) return b; }
    } catch { /* the API is down, slow or over its limits: the static files */ }
    return null;
  })();
  return bundle;
}

async function staticFile<T>(file: string): Promise<T | null> {
  try { const r = await fetch(`${import.meta.env.BASE_URL}${file}`, { cache: 'no-cache' }); if (r.ok) return await r.json() as T; } catch { /* none */ }
  return null;
}

/** One theme: its static file, with the places edited since the last bake laid over it (changed, added, moved, hidden). */
async function theme<T>(name: string, file: string): Promise<T | null> {
  const [b, th] = await Promise.all([getBundle(), staticFile<Header & { places: Record<string, unknown>[] }>(file)]);
  if (!b) return th as T | null;
  const head = b.themes.find(t => t.theme === name);
  if (!head) return null;   // (a theme taken out in the admin)
  const t = th ?? { ...head, places: [] };
  const edited = new Set(b.places.map(p => p.id));
  const places = t.places.filter(p => !edited.has(p.id as string));
  for (const p of b.places) {
    if (p.theme !== name || p.hidden) continue;
    const { theme: _t, sort, hidden: _h, ...rec } = p;
    places.splice(Math.max(0, Math.min(places.length, sort ?? places.length)), 0, rec);
  }
  return { ...t, title: head.title, icon: head.icon, credit: head.credit, places } as T;
}

/** One part of the public data ('events', 'stories', 'businesses' or 'theme:<name>'), the static file as the fallback. */
export async function publicData<T>(part: string, file: string): Promise<T | null> {
  if (part.startsWith('theme:')) return theme<T>(part.slice(6), file);
  const b = await getBundle();
  const v = b ? (b as unknown as Record<string, unknown>)[part] : undefined;
  return v !== undefined ? v as T : staticFile<T>(file);
}
