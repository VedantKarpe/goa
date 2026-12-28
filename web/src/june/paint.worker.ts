// Paints one surface after another beside the page (tex.ts, paintAhead).
import * as P from './paint';
onmessage = e => { const r = (P as unknown as Record<string, () => P.Recipe>)[e.data as string](), a = P.paint(r); (postMessage as any)([r.slice(0, 3).join(' '), a], a.map(q => q.buffer)); };
