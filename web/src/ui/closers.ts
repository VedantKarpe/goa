// Closing whatever is open: every panel has its ✕, and Esc (or the phone's back button) presses the ✕ of the one on top.
// The back button: while a panel is open the page holds one extra history entry, so "back" closes the panel instead of
// leaving Goa; when the last panel shuts that entry is taken off again.

/** Close buttons, the one drawn on top first. */
const TOP_FIRST = ['#photoView .x', '#photoBar [data-p="x"]', '#share [data-x]', '#evcard [data-x]', '#dcard .x', '#keys .x', '#trip .x', '#passport .x', '#discover .x', '#places .x', '#mapX'];

const shown = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

function top(): (() => void) | null {
  for (const s of TOP_FIRST) { const b = document.querySelector(s); if (shown(b)) return () => b.click(); }
  if (document.body.classList.contains('more')) return () => document.body.classList.remove('more');
  return null;
}

/** Shut the panel on top. True when there was one. */
export function closeTop(): boolean { const f = top(); if (f) f(); return !!f; }

export function backCloses() {
  let held = false;   // our extra history entry is there
  addEventListener('popstate', () => { if (!held) return; held = false; closeTop(); });
  setInterval(() => {
    const open = !!top();
    if (open && !held) { history.pushState({ goaPanel: 1 }, ''); held = true; }
    else if (!open && held) { held = false; history.back(); }   // closed by its ✕: take our entry off
  }, 250);
}
