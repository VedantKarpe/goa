// Who may write: the site's owner (signed in through Cloudflare Access) and the agents they allow (an Access service
// token). Cloudflare Access sits in front of /admin and /api/admin and signs every request it lets through; this
// checks that signature here too, so the write API stays shut even if Access were ever switched off or misconfigured.
//
// Settings (Pages project → Settings → Variables), none of them secret:
//   ACCESS_TEAM    the Zero Trust team name (the "<team>" of <team>.cloudflareaccess.com)
//   ACCESS_AUD     the Access application's audience tag
//   ADMIN_EMAILS   who may write by hand, comma-separated (the owner's email)
//   ADMIN_TOKENS   the agents that may write: "client-id=name" pairs, comma-separated (the service tokens' Client IDs)
// Without ACCESS_TEAM and ACCESS_AUD every write is refused.
// On this machine (`wrangler pages dev`, at 127.0.0.1 or localhost) with no Access settings, every request is "local-dev".

let certs = null, certsAt = 0;

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

async function keys(team) {
  if (certs && Date.now() - certsAt < 3600e3) return certs;
  const r = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('certs');
  certs = (await r.json()).keys; certsAt = Date.now(); return certs;
}

/** The checked claims of an Access token, or null. */
async function verify(token, team, aud) {
  const [h, p, s] = token.split('.'); if (!h || !p || !s) return null;
  const head = JSON.parse(new TextDecoder().decode(b64url(h))), claims = JSON.parse(new TextDecoder().decode(b64url(p)));
  if (head.alg !== 'RS256') return null;
  const jwk = (await keys(team)).find(k => k.kid === head.kid); if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;
  const now = Date.now() / 1000;
  if (!(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return null;
  if (claims.iss !== `https://${team}.cloudflareaccess.com`) return null;
  if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(aud)) return null;
  return claims;
}

const list = (s) => (s || '').split(',').map(x => x.trim()).filter(Boolean);

/** Who is asking ("owner@example.com" or "agent:<name>"), or null when they may not write. */
export async function whoIs(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) {
    // `wrangler pages dev` on this machine, with no Access settings: the owner testing (the site itself is never 127.0.0.1)
    const h = new URL(request.url).hostname;
    return h === '127.0.0.1' || h === 'localhost' ? 'local-dev' : null;
  }
  const token = request.headers.get('cf-access-jwt-assertion'); if (!token) return null;
  let c; try { c = await verify(token, env.ACCESS_TEAM, env.ACCESS_AUD); } catch { return null; }
  if (!c) return null;
  if (c.email) return list(env.ADMIN_EMAILS).map(e => e.toLowerCase()).includes(String(c.email).toLowerCase()) ? String(c.email) : null;
  if (c.common_name) {   // a service token: its Client ID
    const t = list(env.ADMIN_TOKENS).map(x => x.split('=')).find(([id]) => id === c.common_name);
    return t ? `agent:${t[1] || t[0]}` : null;
  }
  return null;
}
