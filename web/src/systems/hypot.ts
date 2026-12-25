// The browser's own Math.hypot guards against numbers far beyond anything in Goa and is some ten times slower than a plain
// square root; the town's building asks it millions of times (is there a road here? a wall?). Loaded first by main.ts.
Math.hypot = function (a = 0, b = 0, c = 0, ...more: number[]) { let s = a * a + b * b + c * c; for (let i = 0; i < more.length; i++) s += more[i] * more[i]; return Math.sqrt(s); };
export {};
