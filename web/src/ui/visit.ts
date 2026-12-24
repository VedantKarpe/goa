// A place's visit details, for the map home's card and the game's one-line card: the official links and the facts, each
// with where it came from and when we looked, and the reminder that this isn't the official site. All of it is data
// (`visit` on a place in public/data/themes/*.json, or edited on the admin page): nothing here knows any one place.
import './visit.css';

export type LinkType = 'Official' | "Business's own page" | 'Paid partner';
export interface VisitLink { url: string; owner: string; purpose: string; type: LinkType; checked: string }
export interface VisitFact {
  title: string;
  /** One line, or several (a new line each): those show as a list. */
  text: string;
  /** Where it is from, worded to follow "From " ("a Goa Forest Department notice"), and when (2026-12-24, or in words). */
  source: string; date: string;
  confirmed: boolean;
  /** What to do about it, under the list. */
  note?: string;
}
export interface Visit {
  links: VisitLink[]; facts: VisitFact[];
  /** Who to call: one number, or several with a / between them. */
  phone?: { number: string; name: string };
  /** The day the links were last looked at. */
  checked?: string;
  /** The card's background: a small picture of our own, under public/. */
  picture?: string;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-24 as "24 Dec 2026"; anything else ("2015-16 season") as it is. */
export const day = (d: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d ?? ''); return m ? `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}` : d ?? ''; };
/** Only a web address can be a link, whatever is typed in the admin. */
const web = (u: string) => { try { const p = new URL(u); return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : ''; } catch { return ''; } };
const host = (u: string) => new URL(u).hostname.replace(/^www\./, '');
const tel = (n: string) => String(n ?? '').replace(/[^\d+]/g, '');

/** The short reminder, always in sight. */
export const STRIP = '<p class="v-strip"><span aria-hidden="true">⚠</span> Not the official site. Confirm before you travel.</p>';

/** The reminder in full, with the way to tell us something is wrong (`report`: false where reports are off). */
export function warning(v: Visit | undefined, report: boolean) {
  return `<div class="v-warn"><p><b>Please confirm before you travel.</b> We're not the official site, and details change.${v?.checked ? ` Links checked ${esc(day(v.checked))}.` : ''}</p>${report ? '<button type="button" data-v="report">Something wrong?</button>' : ''}</div>`;
}

/** The facts and the links. */
export function details(v: Visit) {
  const nums = (v.phone?.number ?? '').split('/').map(n => n.trim()).filter(tel), links = (v.links ?? []).filter(l => web(l.url));
  // those numbers, and Goa Tourism's helpline for all of Goa, are links to call them wherever they are written
  const call = (s: string) => { const t = esc(s); return t.replace(new RegExp(`(^|[^\\d₹,])(${[...nums, '1364'].map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!,?\\d)`, 'g'), (_, a: string, n: string) => `${a}<a href="tel:${tel(n)}">${n}</a>`); };
  const fact = (f: VisitFact) => {
    const lines = String(f.text ?? '').split('\n').map(l => l.trim()).filter(Boolean);
    return `<section class="v-fact${f.confirmed ? '' : ' v-un'}"><h3>${esc(f.title)}${f.confirmed ? '' : ' <em>not confirmed</em>'}</h3>
      ${f.confirmed || !f.source ? '' : `<p class="v-src">From ${esc(f.source)}, seen ${esc(day(f.date))}:</p>`}
      ${lines.length > 1 ? `<ul>${lines.map(l => `<li>${call(l)}</li>`).join('')}</ul>` : lines[0] ? `<p>${call(lines[0])}</p>` : ''}
      ${f.note ? `<p class="v-note">${call(f.note)}</p>` : ''}
      ${f.confirmed && f.source ? `<p class="v-src">From ${esc(f.source)}, ${esc(day(f.date))}</p>` : ''}</section>`;
  };
  const row = (l: VisitLink) => `<li><a href="${esc(web(l.url))}" target="_blank" rel="noopener${l.type === 'Paid partner' ? ' sponsored' : ''}"><b>${esc(l.owner)}</b> <i class="${l.type === 'Official' ? 'v-off' : ''}">${esc(l.type)}</i>
      <span>${esc(l.purpose)}</span><small>${esc(host(web(l.url)))} <span aria-hidden="true">↗</span> · checked ${esc(day(l.checked))}<span class="v-sr"> (opens in a new window)</span></small></a></li>`;
  return `${(v.facts ?? []).map(fact).join('')}
    ${links.length || nums.length ? `<section class="v-links"><h3>${links.every(l => l.type === 'Official') ? 'Official links' : 'Links'}</h3><ul>${links.map(row).join('')}${nums.map(n => `<li><a href="tel:${tel(n)}"><b>Call ${esc(n)}</b><span>${esc(v.phone!.name)}</span></a></li>`).join('')}</ul></section>` : ''}`;
}
